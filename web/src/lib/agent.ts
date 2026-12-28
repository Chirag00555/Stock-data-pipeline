import { generateText } from "ai";
import { executeAgentSelectQuery } from "./clickhouse";
import { getGrokModel, SCHEMA_DESCRIPTION } from "./grok";
import { validateSelectQuery } from "./sql-guard";

export async function generateSql(question: string): Promise<string> {
  const model = getGrokModel();
  const { text } = await generateText({
    model,
    system: `${SCHEMA_DESCRIPTION}

Task: Write exactly one read-only ClickHouse SELECT query that answers the user's question.
Rules:
- Return ONLY the SQL statement. No explanations, no conversation, and no markdown/SQL code blocks or fences (do NOT use \`\`\`sql).
- Limit large result sets with LIMIT when appropriate.
- Ensure ClickHouse SQL Rules (e.g. GROUP BY for aggregates, symbol mapping) are strictly adhered to.`,
    prompt: `Question: ${question}`,
  });
  return validateSelectQuery(text);
}

export async function runAnalyticsQuestion(question: string) {
  const sql = await generateSql(question);
  const rows = await executeAgentSelectQuery(sql);
  return { sql, rows, rowCount: rows.length };
}

export function buildSummaryPrompt(
  question: string,
  sql: string,
  rows: Record<string, unknown>[],
): string {
  return `You are a trading desk analyst. Summarize the query results in 2-4 plain-English sentences for a trader.
Be specific with numbers and symbols when available. If the result set is empty, say so and suggest why.

Question: ${question}
SQL: ${sql}
Results (${rows.length} rows): ${JSON.stringify(rows.slice(0, 50), null, 0)}`;
}
