import { describe, expect, it } from "vitest";
import { createSSEParser } from "./sse";

describe("createSSEParser", () => {
  it("parses complete events", () => {
    const parse = createSSEParser();
    expect(
      parse('event: token\ndata: {"delta":"Hi"}\n\nevent: token\ndata: {"delta":"!"}\n\n'),
    ).toEqual([
      { event: "token", data: '{"delta":"Hi"}' },
      { event: "token", data: '{"delta":"!"}' },
    ]);
  });

  it("buffers an event split across chunks", () => {
    const parse = createSSEParser();
    expect(parse("event: tok")).toEqual([]);
    expect(parse('en\ndata: {"del')).toEqual([]);
    expect(parse('ta":"x"}\n\n')).toEqual([{ event: "token", data: '{"delta":"x"}' }]);
  });

  it("defaults the event name and joins multi-line data", () => {
    const parse = createSSEParser();
    expect(parse("data: line one\ndata:line two\n\n")).toEqual([
      { event: "message", data: "line one\nline two" },
    ]);
  });

  it("skips blocks with no data, such as comments", () => {
    const parse = createSSEParser();
    expect(parse(": keep-alive\n\nevent: ping\n\n")).toEqual([]);
  });
});
