export type ToolOptions = Record<string, string | number | boolean>;

export type TransformResult =
  | { status: 'ok'; output: string; warnings?: string[] }
  | {
      status: 'error';
      error: { message: string; line?: number; column?: number };
    };

export type ToolOptionSpec =
  | {
      key: string;
      label: string;
      kind: 'select';
      choices: { value: string; label: string }[];
      default: string;
    }
  | { key: string; label: string; kind: 'checkbox'; default: boolean }
  | {
      key: string;
      label: string;
      kind: 'number' | 'text';
      default: string | number;
    };

export interface ToolModule {
  id: string;
  name: string;
  category: string;
  description: string;
  keywords: string[];
  sample: string;
  secondarySample?: string;
  outputExtension?: string;
  options: ToolOptionSpec[];
  transform: (
    input: string,
    options: ToolOptions,
    secondary?: string,
  ) => TransformResult | Promise<TransformResult>;
}

/** Builds the initial options record from a tool's option specs (defaults). */
export function defaultOptions(tool: ToolModule): ToolOptions {
  const options: ToolOptions = {};
  for (const spec of tool.options) {
    options[spec.key] = spec.default;
  }
  return options;
}
