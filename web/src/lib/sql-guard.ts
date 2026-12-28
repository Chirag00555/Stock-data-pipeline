export class UnsafeQueryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnsafeQueryError";
  }
}

export function stripSqlFences(text: string): string {
  let cleaned = text.trim();
  cleaned = cleaned.replace(/^```(?:sql)?\s*/i, "");
  cleaned = cleaned.replace(/\s*```$/i, "");
  return cleaned.trim();
}

export function validateSelectQuery(query: string): string {
  let normalized = stripSqlFences(query);
  if (!normalized) {
    throw new UnsafeQueryError("Generated SQL was empty");
  }

  // Strip trailing semicolon if present
  normalized = normalized.replace(/;\s*$/, "");

  // Prevent multi-query injection
  if (normalized.includes(";")) {
    throw new UnsafeQueryError("Multiple SQL statements or semi-colons are not allowed");
  }

  if (!/^\s*SELECT\b/i.test(normalized)) {
    throw new UnsafeQueryError(
      `Only SELECT queries are allowed; got: ${normalized.slice(0, 120)}`,
    );
  }

  // Prevent modifications, DDL, administrative commands, and system tables/metadata access
  const forbidden = normalized.match(
    /\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|TRUNCATE|GRANT|REVOKE|ATTACH|DETACH|OPTIMIZE|SYSTEM|KILL)\b/i,
  );
  if (forbidden) {
    throw new UnsafeQueryError(
      `Forbidden statement detected (${forbidden[1]}): ${normalized.slice(0, 120)}`,
    );
  }

  // Block system/metadata schema queries (e.g. system.users, system.settings)
  if (/\b(system|information_schema)\b/i.test(normalized)) {
    throw new UnsafeQueryError(
      "Accessing ClickHouse system tables or database metadata is forbidden",
    );
  }

  return normalized;
}
