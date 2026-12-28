import {
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from "ai";
import { buildSummaryPrompt, runAnalyticsQuestion } from "@/lib/agent";
import { getGrokModel } from "@/lib/grok";
import { UnsafeQueryError } from "@/lib/sql-guard";
import type { StockUIMessage } from "@/lib/types";

export const maxDuration = 60;

function getLastUserText(messages: UIMessage[]): string {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const message = messages[i];
    if (message.role !== "user") continue;
    const textPart = message.parts.find((part) => part.type === "text");
    if (textPart && "text" in textPart) {
      return textPart.text;
    }
  }
  return "";
}

export async function POST(req: Request) {
  const { messages }: { messages: StockUIMessage[] } = await req.json();
  const question = getLastUserText(messages);

  if (!question.trim()) {
    return Response.json({ error: "Question is required" }, { status: 400 });
  }

  const stream = createUIMessageStream<StockUIMessage>({
    originalMessages: messages,
    execute: async ({ writer }) => {
      writer.write({
        type: "data-notification",
        data: { message: "Generating SQL query…", level: "info" },
        transient: true,
      });

      writer.write({
        type: "data-query",
        id: "query-result",
        data: {
          sql: "",
          rows: [],
          rowCount: 0,
          status: "loading",
        },
      });

      try {
        const { sql, rows, rowCount } = await runAnalyticsQuestion(question);

        writer.write({
          type: "data-query",
          id: "query-result",
          data: { sql, rows, rowCount, status: "ready" },
        });

        const result = streamText({
          model: getGrokModel(),
          system:
            "You are a trading desk analyst. Answer clearly and concisely for a trader audience.",
          messages: [
            ...(await convertToModelMessages(messages.slice(0, -1))),
            {
              role: "user",
              content: buildSummaryPrompt(question, sql, rows),
            },
          ],
        });

        writer.merge(toUIMessageStream({ stream: result.stream }));
      } catch (error) {
        const message =
          error instanceof UnsafeQueryError
            ? error.message
            : error instanceof Error
              ? error.message
              : "Failed to run analytics query";

        writer.write({
          type: "data-query",
          id: "query-result",
          data: {
            sql: "",
            rows: [],
            rowCount: 0,
            status: "error",
            error: message,
          },
        });

        writer.write({
          type: "data-notification",
          data: { message, level: "error" },
          transient: true,
        });
      }
    },
  });

  return createUIMessageStreamResponse({ stream });
}
