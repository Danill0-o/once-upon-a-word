import { TextToSpeechClient } from '@google-cloud/text-to-speech';
import { createInterface } from 'node:readline/promises';

export const defaultVoice = 'en-GB-Chirp3-HD-Gacrux';

export function googleProvider(env) {
  return async ({text, track, language}) => {
    const client = new TextToSpeechClient({projectId:env.GOOGLE_CLOUD_PROJECT || 'onde-upon-a-word'});
    try {
      const [response] = await client.synthesizeSpeech({
        input:{text}, voice:{name:track.voice, languageCode:language}, audioConfig:{audioEncoding:'MP3'}
      }, {retry:null, timeout:90000});
      return Buffer.from(response.audioContent ?? [], typeof response.audioContent === 'string' ? 'base64' : undefined);
    } finally { await client.close(); }
  };
}

export async function confirmPlan(report) {
  console.log(JSON.stringify(report,null,2));
  if (!process.stdin.isTTY) return false;
  const prompt = createInterface({input:process.stdin,output:process.stdout});
  try { return (await prompt.question('Enviar estas faixas ao Google? Digite SIM para confirmar: ')).trim() === 'SIM'; }
  finally { prompt.close(); }
}

export function checkMp3(bytes) {
  let pos = 0;
  if (bytes.toString('ascii',0,3) === 'ID3') {
    const size = bytes.subarray(6,10);
    if (size.length !== 4 || size.some(n=>n>127)) throw new Error('ID3 inválido');
    pos = 10 + size.reduce((sum,n)=>128*sum+n,0) + (bytes[3]===4 && (bytes[5]&16) ? 10 : 0);
  }
  let frames = 0;
  while (pos < bytes.length) {
    if (bytes.length-pos===128 && bytes.toString('ascii',pos,pos+3)==='TAG') break;
    const version = (bytes[pos+1]>>3)&3;
    const rateIndex = (bytes[pos+2]>>2)&3;
    const bitrate = (version===3 ? [0,32,40,48,56,64,80,96,112,128,160,192,224,256,320] :
      [0,8,16,24,32,40,48,56,64,80,96,112,128,144,160])[bytes[pos+2]>>4];
    if (bytes[pos]!==255 || (bytes[pos+1]&230)!==226 || version===1 || !bitrate || rateIndex===3) throw new Error('Quadro MP3 inválido');
    const rate = [44100,48000,32000][rateIndex] / (version===3 ? 1 : version===2 ? 2 : 4);
    pos += Math.floor((version===3 ? 144000 : 72000)*bitrate/rate) + ((bytes[pos+2]>>1)&1);
    if (pos>bytes.length) throw new Error('Quadro MP3 truncado');
    frames++;
  }
  if (frames<2) throw new Error('MP3 incompleto');
}
