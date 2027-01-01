// 파일 한도와 글자 읽기. 웹(js/savefile.js)과 앱(electron/read-file.js)이 함께 쓴다. 압축은 부르는 쪽이 이 한도 안에서 푼다.

const MB = 1024 * 1024
export const LIMITS = {
  /** 고른 파일의 크기. 압축하지 않은 예전 .json 세이브도 열리게 넉넉히 둔다 */
  file: 256 * MB,
  /** 압축을 푼 뒤의 크기. 작은 파일이 메모리를 다 쓰지 못하게 한다 */
  text: 256 * MB,
}
export const megabytes = (bytes: number) => Math.max(1, Math.round(bytes / MB))

/**
 * 바이트 → 글자. damaged는 UTF-8이 아닌 바이트가 있어 일부 글자를 �로 바꿨다는 뜻이다.
 * 메모장의 "유니코드" 저장(UTF-16)은 앞의 표시를 보고 그대로 읽는다.
 */
export function decodeText(bytes: Uint8Array): { text: string; damaged: boolean } {
  const label =
    bytes[0] === 0xff && bytes[1] === 0xfe
      ? 'utf-16le'
      : bytes[0] === 0xfe && bytes[1] === 0xff
        ? 'utf-16be'
        : 'utf-8'
  try {
    return { text: new TextDecoder(label, { fatal: true }).decode(bytes), damaged: false }
  } catch {
    return { text: new TextDecoder(label).decode(bytes), damaged: true }
  }
}
