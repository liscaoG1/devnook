export interface FileToolContext {
  getSplit(): number;
  saveSplit(value: number): void;
}

export interface FileToolHandle {
  destroy(): void;
}

export interface FileToolModule {
  id: string;
  name: string;
  category: string;
  description: string;
  keywords: string[];
  inputDescription?: string;
  mount(container: HTMLElement, context: FileToolContext): FileToolHandle;
}
