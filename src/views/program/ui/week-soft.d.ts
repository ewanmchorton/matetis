export function createWeekEffect(options: {
  host: HTMLElement;
  card: HTMLElement;
  circles: NodeListOf<HTMLElement>;
}): {
  update(progress: { userId: string; weekId: string; completed: number }): Promise<string>;
  replayPreview(): string;
  destroy(): void;
};
