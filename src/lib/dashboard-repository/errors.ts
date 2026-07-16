export class DashboardRepositoryError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "DashboardRepositoryError";
    this.code = code;
  }
}

export class GeneratedTodayFileMissingError extends DashboardRepositoryError {
  constructor(filePath: string) {
    super(
      "GENERATED_TODAY_FILE_MISSING",
      `Generated Today dashboard state was not found: ${filePath}`,
    );
  }
}

export class GeneratedTodayJsonMalformedError extends DashboardRepositoryError {
  constructor(filePath: string) {
    super(
      "GENERATED_TODAY_JSON_MALFORMED",
      `Generated Today dashboard state is not valid JSON: ${filePath}`,
    );
  }
}

export class GeneratedTodaySchemaMismatchError extends DashboardRepositoryError {
  constructor(message: string) {
    super(
      "GENERATED_TODAY_SCHEMA_MISMATCH",
      `Generated Today dashboard state does not match the expected schema: ${message}`,
    );
  }
}

export class GeneratedTodayReadFailureError extends DashboardRepositoryError {
  constructor(filePath: string, message: string) {
    super(
      "GENERATED_TODAY_READ_FAILURE",
      `Could not read generated Today dashboard state at ${filePath}: ${message}`,
    );
  }
}

export class GeneratedWorkFileMissingError extends DashboardRepositoryError {
  constructor(filePath: string) {
    super(
      "GENERATED_WORK_FILE_MISSING",
      `Generated Work dashboard state was not found: ${filePath}`,
    );
  }
}

export class GeneratedWorkJsonMalformedError extends DashboardRepositoryError {
  constructor(filePath: string) {
    super(
      "GENERATED_WORK_JSON_MALFORMED",
      `Generated Work dashboard state is not valid JSON: ${filePath}`,
    );
  }
}

export class GeneratedWorkSchemaMismatchError extends DashboardRepositoryError {
  constructor(message: string) {
    super(
      "GENERATED_WORK_SCHEMA_MISMATCH",
      `Generated Work dashboard state does not match the expected schema: ${message}`,
    );
  }
}

export class GeneratedWorkReadFailureError extends DashboardRepositoryError {
  constructor(filePath: string, message: string) {
    super(
      "GENERATED_WORK_READ_FAILURE",
      `Could not read generated Work dashboard state at ${filePath}: ${message}`,
    );
  }
}

export class GeneratedFitnessFileMissingError extends DashboardRepositoryError {
  constructor(filePath: string) {
    super(
      "GENERATED_FITNESS_FILE_MISSING",
      `Generated Fitness dashboard state was not found: ${filePath}`,
    );
  }
}

export class GeneratedFitnessJsonMalformedError extends DashboardRepositoryError {
  constructor(filePath: string) {
    super(
      "GENERATED_FITNESS_JSON_MALFORMED",
      `Generated Fitness dashboard state is not valid JSON: ${filePath}`,
    );
  }
}

export class GeneratedFitnessSchemaMismatchError extends DashboardRepositoryError {
  constructor(message: string) {
    super(
      "GENERATED_FITNESS_SCHEMA_MISMATCH",
      `Generated Fitness dashboard state does not match the expected schema: ${message}`,
    );
  }
}

export class GeneratedFitnessReadFailureError extends DashboardRepositoryError {
  constructor(filePath: string, message: string) {
    super(
      "GENERATED_FITNESS_READ_FAILURE",
      `Could not read generated Fitness dashboard state at ${filePath}: ${message}`,
    );
  }
}

export class GeneratedGoalsFileMissingError extends DashboardRepositoryError {
  constructor(filePath: string) {
    super(
      "GENERATED_GOALS_FILE_MISSING",
      `Generated Goals dashboard state was not found: ${filePath}`,
    );
  }
}

export class GeneratedGoalsJsonMalformedError extends DashboardRepositoryError {
  constructor(filePath: string) {
    super(
      "GENERATED_GOALS_JSON_MALFORMED",
      `Generated Goals dashboard state is not valid JSON: ${filePath}`,
    );
  }
}

export class GeneratedGoalsSchemaMismatchError extends DashboardRepositoryError {
  constructor(message: string) {
    super(
      "GENERATED_GOALS_SCHEMA_MISMATCH",
      `Generated Goals dashboard state does not match the expected schema: ${message}`,
    );
  }
}

export class GeneratedGoalsReadFailureError extends DashboardRepositoryError {
  constructor(filePath: string, message: string) {
    super(
      "GENERATED_GOALS_READ_FAILURE",
      `Could not read generated Goals dashboard state at ${filePath}: ${message}`,
    );
  }
}

export class GeneratedFinanceFileMissingError extends DashboardRepositoryError {
  constructor(filePath: string) {
    super(
      "GENERATED_FINANCE_FILE_MISSING",
      `Generated Finance dashboard state was not found: ${filePath}`,
    );
  }
}

export class GeneratedFinanceJsonMalformedError extends DashboardRepositoryError {
  constructor(filePath: string) {
    super(
      "GENERATED_FINANCE_JSON_MALFORMED",
      `Generated Finance dashboard state is not valid JSON: ${filePath}`,
    );
  }
}

export class GeneratedFinanceSchemaMismatchError extends DashboardRepositoryError {
  constructor(message: string) {
    super(
      "GENERATED_FINANCE_SCHEMA_MISMATCH",
      `Generated Finance dashboard state does not match the expected schema: ${message}`,
    );
  }
}

export class GeneratedFinanceReadFailureError extends DashboardRepositoryError {
  constructor(filePath: string, message: string) {
    super(
      "GENERATED_FINANCE_READ_FAILURE",
      `Could not read generated Finance dashboard state at ${filePath}: ${message}`,
    );
  }
}

export class UnsupportedDashboardDataSourceError extends DashboardRepositoryError {
  constructor(value: string) {
    super(
      "UNSUPPORTED_DASHBOARD_DATA_SOURCE",
      `Unsupported DASHBOARD_DATA_SOURCE value: ${value}`,
    );
  }
}
