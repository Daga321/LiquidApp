// @vitest-environment jsdom
import React from "react";
import type { PropsWithChildren } from "react";
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { IProperty } from "../../Types/Models/Property";
import { IAdjustment } from "../../Types/Models/Adjustment";
import { StateProvider, useStateContext } from "../../src/Utils/StateContext";
import { useLiquidation } from "../../src/Utils/useLiquidation";
import { AdjustmentTypeEnum } from "../../src/Models/Enums/AdjustmentTypeEnum";
import { LiquidationMethodEnum } from "../../src/Models/Enums/LiquidationMethodEnum";

const wrapper = ({ children }: PropsWithChildren) =>
  React.createElement(StateProvider, null, children);

const createProperty = (
  name: string,
  method: IProperty["method"],
  baseValue: number,
  adjustmentsList: IAdjustment[] = [],
): IProperty => ({
  name,
  method,
  baseValue,
  amountToPay: 0,
  adjustmentValue: 0,
  totalToPay: 0,
  adjustmentsList,
});

const runLiquidation = (
  billValue: number,
  properties: IProperty[],
  unitCost = 0,
) => {
  const { result } = renderHook(
    () => {
      const context = useStateContext();
      const { performLiquidation } = useLiquidation();
      return { context, performLiquidation };
    },
    { wrapper },
  );

  act(() => {
    result.current.context.updateInvoice("billValue", billValue);
    result.current.context.updateInvoice("unitCost", unitCost);
    properties.forEach((property) =>
      result.current.context.addProperty(property),
    );
  });

  act(() => {
    result.current.performLiquidation();
  });

  return result.current.context.data;
};

describe("useLiquidation", () => {
  it("allocates a $100 bill by the assigned percentages", () => {
    const data = runLiquidation(100, [
      createProperty("A", LiquidationMethodEnum.PERCENTAGE, 30),
      createProperty("B", LiquidationMethodEnum.PERCENTAGE, 40),
      createProperty("C", LiquidationMethodEnum.PERCENTAGE, 30),
    ]);

    expect(data.properties.map((property) => property.amountToPay)).toEqual([
      30, 40, 30,
    ]);
    expect(data.properties.map((property) => property.totalToPay)).toEqual([
      30, 40, 30,
    ]);
  });

  it("splits the bill among people and assigns leftover cents deterministically", () => {
    const data = runLiquidation(100, [
      createProperty("A", LiquidationMethodEnum.PEOPLE, 1),
      createProperty("B", LiquidationMethodEnum.PEOPLE, 1),
      createProperty("C", LiquidationMethodEnum.PEOPLE, 1),
    ]);

    expect(data.invoice.valuePerPeople).toBe(33.33);
    expect(data.properties.map((property) => property.amountToPay)).toEqual([
      33.34, 33.33, 33.33,
    ]);
    expect(
      data.properties.reduce(
        (sum, property) => sum + Math.round(property.amountToPay * 100),
        0,
      ),
    ).toBe(10000);
  });

  it("allocates percentages first, then divides the remainder among people", () => {
    const data = runLiquidation(100.01, [
      createProperty("A", LiquidationMethodEnum.PERCENTAGE, 30),
      createProperty("B", LiquidationMethodEnum.PERCENTAGE, 40),
      createProperty("C", LiquidationMethodEnum.PEOPLE, 2),
      createProperty("D", LiquidationMethodEnum.PEOPLE, 1),
    ]);

    expect(data.invoice.valuePerPeople).toBe(10);
    expect(data.properties.map((property) => property.amountToPay)).toEqual([
      30, 40.01, 20, 10,
    ]);
    expect(
      data.properties.reduce(
        (sum, property) => sum + Math.round(property.amountToPay * 100),
        0,
      ),
    ).toBe(10001);
  });

  it("calculates consumption from unit cost and consumed units", () => {
    const data = runLiquidation(
      0,
      [createProperty("A", LiquidationMethodEnum.CONSUMPTION, 3)],
      1.15,
    );

    expect(data.properties[0].amountToPay).toBe(3.45);
    expect(data.properties[0].totalToPay).toBe(3.45);
  });

  it("calculates shared discounts and extra charges for every property", () => {
    const adjustments: IAdjustment[] = [
      {
        note: "Cargo común",
        value: 1.25,
        type: AdjustmentTypeEnum.EXTRA_CHARGE,
      },
      {
        note: "Descuento común",
        value: 0.4,
        type: AdjustmentTypeEnum.DISCOUNT,
      },
    ];
    const data = runLiquidation(
      0,
      [
        createProperty("A", LiquidationMethodEnum.CONSUMPTION, 1, adjustments),
        createProperty("B", LiquidationMethodEnum.CONSUMPTION, 2, adjustments),
      ],
      10,
    );

    expect(data.properties.map((property) => property.amountToPay)).toEqual([
      10, 20,
    ]);
    expect(data.properties.map((property) => property.adjustmentValue)).toEqual(
      [0.85, 0.85],
    );
    expect(data.properties.map((property) => property.totalToPay)).toEqual([
      10.85, 20.85,
    ]);
  });
});
