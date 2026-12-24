// 패키지의 타입 선언은 이 번들 경로를 다루지 않으므로 실제로 쓰는 부분만 적는다.
declare module "libheif-js/libheif-wasm/libheif-bundle.js" {
  type Opaque = object;
  interface HeifError {
    code: Opaque;
    message: string;
  }
  interface HeifImage {
    /** `data`는 WASM 메모리를 직접 가리킨다. */
    channels: Array<{ width: number; height: number; stride: number; data: Uint8Array }>;
  }
  interface Libheif {
    heif_error_code: { heif_error_Ok: Opaque };
    heif_colorspace: { heif_colorspace_RGB: Opaque };
    heif_chroma: { heif_chroma_interleaved_RGB: Opaque };
    heif_context_alloc(): Opaque;
    heif_context_read_from_memory(context: Opaque, data: Uint8Array): HeifError;
    heif_js_context_get_primary_image_handle(context: Opaque): Opaque | HeifError;
    heif_js_decode_image2(
      handle: Opaque,
      colorspace: Opaque,
      chroma: Opaque,
    ): Promise<HeifImage | HeifError>;
  }
  export default function createLibheif(): Libheif;
}
