import { typograph } from "@/shared/lib/typograph";

/** В админке каждый перенос строки отделяет абзац или пункт списка. */
export function ContentParagraphs({ text }: { text: string }) {
  const blocks: { kind: "paragraph" | "list"; lines: string[] }[] = [];
  for (const raw of text.split(/\r\n?|\n/)) {
    const line = raw.trim();
    if (!line) continue;

    if (line.startsWith("• ")) {
      const previous = blocks.at(-1);
      const item = line.slice(2);
      if (previous?.kind === "list") previous.lines.push(item);
      else blocks.push({ kind: "list", lines: [item] });
    } else {
      blocks.push({ kind: "paragraph", lines: [line] });
    }
  }

  return (
    <div className="flex flex-col gap-4 type-body text-foreground">
      {blocks.map((block, index) => block.kind === "list" ? (
        <ul key={index} className="list-disc space-y-1 pl-5">
          {block.lines.map((line, itemIndex) => <li key={itemIndex}>{typograph(line)}</li>)}
        </ul>
      ) : <p key={index}>{typograph(block.lines[0])}</p>)}
    </div>
  );
}
