import { useStateContext } from "./StateContext";
import { LiquidationMethodEnum } from "../Models/Enums/LiquidationMethodEnum";
import { AdjustmentTypeEnum } from "../Models/Enums/AdjustmentTypeEnum";
import { IProperty } from "../../Types/Models/Property";

interface WeightedProperty {
    index: number;
    weight: number;
}

const toCents = (amount: number): number => Math.round((amount + Number.EPSILON) * 100);
const fromCents = (amount: number): number => amount / 100;

function allocateCentsByWeight(totalCents: number, properties: WeightedProperty[]): Map<number, number> {
    const totalWeight = properties.reduce((sum, property) => sum + property.weight, 0);
    if (totalWeight <= 0) {
        return new Map();
    }

    const allocations = properties.map(property => {
        const numerator = totalCents * property.weight;
        return {
            index: property.index,
            cents: Math.floor(numerator / totalWeight),
            remainder: numerator % totalWeight
        };
    });

    const centsToDistribute = totalCents - allocations.reduce((sum, allocation) => sum + allocation.cents, 0);
    const priority = [...allocations].sort((a, b) => b.remainder - a.remainder || a.index - b.index);

    for (let index = 0; index < centsToDistribute; index++) {
        priority[index].cents += 1;
    }

    return new Map(allocations.map(allocation => [allocation.index, allocation.cents]));
}

/**
 * Custom hook for handling liquidation calculations
 * Manages the calculation logic for property liquidations based on invoice data
 */
export const useLiquidation = () => {
    const { data, updateProperty, updateInvoice } = useStateContext();

    /**
     * Performs liquidation calculation for all properties
     * Updates the properties using updateProperty helper
     */
    function performLiquidation(): void {
        const { invoice, properties } = data;
        const invoiceCents = toCents(invoice.billValue);
        const percentageProperties: WeightedProperty[] = [];
        const peopleProperties: WeightedProperty[] = [];

        const totalPercentage = properties.reduce((sum, property, index) => {
            if (property.method.Key === LiquidationMethodEnum.PERCENTAGE.Key) {
                percentageProperties.push({ index, weight: property.baseValue });
                return sum + property.baseValue;
            }
            if (property.method.Key === LiquidationMethodEnum.PEOPLE.Key) {
                peopleProperties.push({ index, weight: property.baseValue });
            }
            return sum;
        }, 0);

        const percentageCents = Math.round(invoiceCents * totalPercentage / 100);
        const amountByProperty = Array<number>(properties.length).fill(0);

        for (const [index, amount] of allocateCentsByWeight(percentageCents, percentageProperties)) {
            amountByProperty[index] = amount;
        }

        const remainingCents = invoiceCents - percentageCents;
        const totalPeople = peopleProperties.reduce((sum, property) => sum + property.weight, 0);
        const centsPerPerson = totalPeople > 0 ? Math.floor(remainingCents / totalPeople) : 0;
        let extraPersonCents = totalPeople > 0 ? remainingCents % totalPeople : 0;

        for (const property of peopleProperties) {
            const extraCents = Math.min(property.weight, extraPersonCents);
            amountByProperty[property.index] = centsPerPerson * property.weight + extraCents;
            extraPersonCents -= extraCents;
        }

        const calculatedValuePerPeople = totalPeople > 0
            ? fromCents(Math.round(remainingCents / totalPeople))
            : 0;
        updateInvoice('valuePerPeople', calculatedValuePerPeople);

        properties.forEach((property: IProperty, index) => {
            if (property.method.Key === LiquidationMethodEnum.CONSUMPTION.Key) {
                amountByProperty[index] = toCents(invoice.unitCost) * property.baseValue;
            }

            const amountToPayCents = amountByProperty[index];
            const adjustmentValueCents = property.adjustmentsList.reduce((sum, adjustment) => {
                const adjustmentCents = toCents(adjustment.value);
                if (adjustment.type.Key === AdjustmentTypeEnum.DISCOUNT.Key) {
                    return sum - adjustmentCents;
                }
                if (adjustment.type.Key === AdjustmentTypeEnum.EXTRA_CHARGE.Key) {
                    return sum + adjustmentCents;
                }
                return sum;
            }, 0);

            updateProperty(index, 'amountToPay', fromCents(amountToPayCents));
            updateProperty(index, 'adjustmentValue', fromCents(adjustmentValueCents));
            updateProperty(index, 'totalToPay', fromCents(amountToPayCents + adjustmentValueCents));
        });
    }

    return {
        performLiquidation
    };
};
