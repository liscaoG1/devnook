declare module 'qrcode/lib/core/qrcode' {
  export interface QrCoreCreateOptions {
    errorCorrectionLevel?: 'L' | 'M' | 'Q' | 'H';
    version?: number;
    maskPattern?: number;
  }

  export interface QrCoreSymbol {
    modules: {
      size: number;
      data: Uint8Array;
    };
  }

  export function create(data: string, options?: QrCoreCreateOptions): QrCoreSymbol;
}
