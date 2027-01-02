import { ValidationBase } from "./ValidationBase";
import { IValidationResult } from "../../Types/Validation/ValidationBase";
import {
  IGeneralDataValidation,
  IDateValidationData,
  IServiceValidationData,
  IMonetaryValidationData,
} from "../../Types/Validation/GeneralDataValidation";

/**
 * Specific validation for general data form
 */
export class GeneralDataValidation extends ValidationBase {
  constructor() {
    super();
  }

  /**
   * Validates all fields in the general data form
   * @param {Object} data - Invoice data object
   * @returns {Object} Validation result
   */
  validate(data: IGeneralDataValidation): IValidationResult {
    this.clearErrors();
    let isValid = true;

    // Validate service selection - first check if any service was selected
    if (!this.validateServiceSelection(data)) {
      isValid = false;
    }

    // Required date validations
    if (
      !this.validateRequired(
        data.periodStart,
        "periodStart",
        "Ingrese la fecha de inicio del período",
      )
    ) {
      isValid = false;
    }

    if (
      !this.validateRequired(
        data.periodEnd,
        "periodEnd",
        "Ingrese la fecha de fin del período",
      )
    ) {
      isValid = false;
    }

    if (
      !this.validateRequired(
        data.dueDate,
        "dueDate",
        "Seleccione la fecha límite de pago",
      )
    ) {
      isValid = false;
    }

    // Validate date logic
    if (!this.validateDateLogic(data)) {
      isValid = false;
    }

    // Validate monetary values based on meter type
    const meterType = data.singleMeter ? "single" : "multiple";
    if (!this.validateMonetaryValues(data, meterType)) {
      isValid = false;
    }

    this.setValidState(isValid);
    return this.getValidationResult();
  }

  /**
   * Validates complex date logic
   * @param {Object} data - Invoice data
   * @returns {boolean}
   */
  validateDateLogic(data: IDateValidationData): boolean {
    let isValid = true;
    const today = new Date().toISOString().split("T")[0];
    const dateFields: Array<[keyof IDateValidationData, string]> = [
      ["periodStart", data.periodStart],
      ["periodEnd", data.periodEnd],
      ["dueDate", data.dueDate],
    ];

    for (const [field, dateValue] of dateFields) {
      if (dateValue && !this.isValidCalendarDate(dateValue)) {
        this.addError(field, "Ingrese una fecha válida con formato AAAA-MM-DD");
        isValid = false;
      }
    }

    const isPeriodStartValid =
      !data.periodStart || this.isValidCalendarDate(data.periodStart);
    const isPeriodEndValid =
      !data.periodEnd || this.isValidCalendarDate(data.periodEnd);
    const isDueDateValid =
      !data.dueDate || this.isValidCalendarDate(data.dueDate);

    // Start date cannot be in the future
    if (data.periodStart && isPeriodStartValid) {
      if (
        !this.validateDateNotFuture(
          data.periodStart,
          "periodStart",
          "La fecha no puede ser en el futuro",
        )
      ) {
        isValid = false;
      }
    }

    // End date must be after start and before today
    if (data.periodEnd && isPeriodEndValid) {
      this.addError("periodEnd", "");
      if (
        data.periodStart &&
        isPeriodStartValid &&
        !this.validateDateAfter(
          data.periodEnd,
          data.periodStart,
          "periodEnd",
          "Debe ser posterior al inicio del período",
        )
      ) {
        isValid = false;
      }
      if (data.periodEnd > today) {
        this.addError("periodEnd", "No puede ser posterior a hoy");
        isValid = false;
      }
    }

    // Due date must be after period end
    if (data.dueDate && isDueDateValid && data.periodEnd && isPeriodEndValid) {
      if (
        !this.validateDateAfter(
          data.dueDate,
          data.periodEnd,
          "dueDate",
          "Debe ser posterior al fin del período",
        )
      ) {
        isValid = false;
      }
    }

    return isValid;
  }

  private isValidCalendarDate(dateValue: string): boolean {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateValue);
    if (!match) {
      return false;
    }

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);

    if (year < 1 || month < 1 || month > 12 || day < 1) {
      return false;
    }

    const isLeapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const daysInMonth = [
      31,
      isLeapYear ? 29 : 28,
      31,
      30,
      31,
      30,
      31,
      31,
      30,
      31,
      30,
      31,
    ];

    return day <= daysInMonth[month - 1];
  }

  /**
   * Validates only monetary values based on meter type
   * @param {Object} data - Monetary data
   * @param {string} meterType - Meter type
   * @returns {boolean}
   */
  validateMonetaryValues(
    data: IMonetaryValidationData,
    meterType: "single" | "multiple",
  ): boolean {
    let isValid = true;

    if (meterType === "single") {
      if (
        !this.validateMinNumber(
          data.billValue!,
          "billValue",
          1,
          "Debe ser un número mayor o igual a 1",
        )
      ) {
        isValid = false;
      }
    } else if (meterType === "multiple") {
      if (
        !this.validateRequired(
          data.unit!,
          "unit",
          "Especifique la unidad de facturación",
        )
      ) {
        isValid = false;
      }

      if (
        !this.validateMinNumber(
          data.unitCost!,
          "unitCost",
          1,
          "Debe ser un número mayor o igual a 1",
        )
      ) {
        isValid = false;
      }
    }

    return isValid;
  }

  /**
   * Validates service selection from dropdown and custom input if needed
   * @param {Object} data - Invoice data object
   * @returns {boolean}
   */
  validateServiceSelection(data: IServiceValidationData): boolean {
    // Check if a service option has been selected (not the default empty option)
    if (!data.serviceOption || data.serviceOption === "") {
      this.addError(
        "serviceOption",
        "Por favor seleccione un servicio del menú desplegable",
      );
      return false;
    }

    // If "Otro" (Other) is selected, validate the custom service name
    if (data.serviceOption === "Otro") {
      if (
        !this.validateRequired(
          data.serviceName,
          "serviceName",
          "Ingrese el nombre del servicio",
        )
      ) {
        return false;
      }
    }

    return true;
  }
}
