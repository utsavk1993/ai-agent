export interface RawEvent {
  event: string;
  data: string;
}

/**
 * Server-Sent Events parser. Network chunks don't line up with events (one
 * chunk can hold half an event, or three), so we buffer text until we see the
 * blank line that ends each event.
 */
export function createSSEParser(): (chunk: string) => RawEvent[] {
  let buffer = "";
  return (chunk) => {
    buffer += chunk;
    const events: RawEvent[] = [];
    let end: number;
    while ((end = buffer.indexOf("\n\n")) !== -1) {
      const block = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      let event = "message";
      const data: string[] = [];
      for (const line of block.split("\n")) {
        if (line.startsWith("event:")) event = line.slice(6).trim();
        else if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
      }
      if (data.length > 0) events.push({ event, data: data.join("\n") });
    }
    return events;
  };
}
