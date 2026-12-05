// MPEG-2 Layer III silencioso para testar transporte e decodificação sem serviços externos.
export function silentMp3() {
  const frame = Buffer.alloc(144);
  frame.set([0xff, 0xf3, 0x64, 0xc0]);
  return Buffer.concat(Array(60).fill(frame));
}
