/// <reference lib="webworker" />
declare const self: DedicatedWorkerGlobalScope;

import BASIS, { type BasisModule, type KTX2ImageLevelInfo } from "./basis_encoder/basis_encoder.js";

export class KTXTranscoder{
  private static _instance: KTXTranscoder;
  public static getInstance(){
    if(!this._instance){
      this._instance = new KTXTranscoder();
    }
    return this._instance;
  }
  private _inited: boolean;
  private _basisModule?: BasisModule;
  private constructor(){
    this._inited = false;
  }
  public async init(){
    if(this._inited) return;
    this._basisModule = await BASIS();
    this._inited = true;
  }
  public transcode(param: KTXTranscodeParam){
    if(!this._inited) throw "call init() before call this function";
    if(!this._basisModule) throw "fail to init this._basisModule";

    const { ktx2, type } = param;
    const result: { info: KTX2ImageLevelInfo, compressed: Uint8Array }[] = [];

    const basisModule = this._basisModule;
    const { initializeBasis, KTX2File, transcoder_texture_format } = basisModule;
    initializeBasis();

    const ktx2File = new KTX2File(ktx2);
    if(!ktx2File.isValid()) throw "error: ktx2File.isValid()";
    if(!ktx2File.startTranscoding()) throw "error: startTranscoding";
    
    let format: number;
    if(type === "rgba") format = transcoder_texture_format.cTFRGBA32.value;
    else if(type === "bc1") format = transcoder_texture_format.cTFBC1_RGB.value;
    else if(type === "bc3") format = transcoder_texture_format.cTFBC3_RGBA.value;
    else if(type === "bc5") format = transcoder_texture_format.cTFBC5_RG.value;
    else throw "error cant pick format";

    const layerIdx = 0;
    const faceIdx = 0;
    const nLevel = ktx2File.getLevels();
    for(let levelIdx = 0; levelIdx < nLevel; levelIdx++){
      const imageLevelInfo = ktx2File.getImageLevelInfo(levelIdx, layerIdx, faceIdx);
      const size = ktx2File.getImageTranscodedSizeInBytes(levelIdx, layerIdx, faceIdx, format);
      const outBuffer = new Uint8Array(size);
      const flags = 0;
      const status = ktx2File.transcodeImageWithFlags(
        outBuffer, levelIdx, layerIdx, faceIdx, format, flags, -1, -1
      );
      if(status === 0) throw "error: transcodeImageWithFlags";
      result.push({ info: imageLevelInfo, compressed: outBuffer });
    }

    return result;
  }
  public static transcodeAsync(param: KTXTranscodeParam){
    const promise = new Promise<KTXTranscodeResponse>((resolve, reject) => {
      const worker = new Worker(new URL("./ktx-transcoder.js", import.meta.url), {
        type: "module"
      });
      const cleanup = () => {
        worker.terminate();
      }
      const ktxTranscoderRequest: KTXTranscodeRequest = {
        type: "transcode",
        param,
      };
      worker.postMessage(ktxTranscoderRequest);
      worker.onmessage = (event: MessageEvent<KTXTranscodeResponse>) => {
        resolve(event.data);
        cleanup();
      };
      worker.onerror = (event) => {
        reject(event.error);
        cleanup();
      };
    });
    return promise;
  }
  public transcodeCube(param: KTXTranscodeCubeParam){
    if(!this._inited) throw "call init() before call this function";
    if(!this._basisModule) throw "fail to init this._basisModule";

    const { ktx2, type } = param;
    const result: {
      info: KTX2ImageLevelInfo, compressed: Uint8Array
    }[][] = Array.from({ length: 6 }, () => []);

    const basisModule = this._basisModule;
    const { initializeBasis, KTX2File, transcoder_texture_format } = basisModule;
    initializeBasis();

    const ktx2File = new KTX2File(ktx2);
    if(!ktx2File.isValid()) throw "error: ktx2File.isValid()";
    if(!ktx2File.startTranscoding()) throw "error: startTranscoding";

    let format: number;
    if(type === "bc6h") format = transcoder_texture_format.cTFBC6H.value;
    else throw "error cant pick format";

    const layerIdx = 0;
    const nFace = ktx2File.getFaces();
    const nLevel = ktx2File.getLevels();
    for(let faceIdx = 0; faceIdx < nFace; faceIdx++){
      for(let levelIdx = 0; levelIdx < nLevel; levelIdx++){
        const imageLevelInfo = ktx2File.getImageLevelInfo(levelIdx, layerIdx, faceIdx);
        const size = ktx2File.getImageTranscodedSizeInBytes(levelIdx, layerIdx, faceIdx, format);
        const outBuffer = new Uint8Array(size);
        const flags = 0;
        const status = ktx2File.transcodeImageWithFlags(
          outBuffer, levelIdx, layerIdx, faceIdx, format, flags, -1, -1
        );
        if(status === 0) throw "error: transcodeImageWithFlags";
        result[faceIdx].push({ info: imageLevelInfo, compressed: outBuffer });
      }
    }

    return result;
  }
  public static transcodeCubeAsync(param: KTXTranscodeCubeParam){
    const promise = new Promise<KTXTranscodeCubeResponse>((resolve, reject) => {
      const worker = new Worker(new URL("./ktx-transcoder.js", import.meta.url), {
        type: "module"
      });
      const cleanup = () => {
        worker.terminate();
      }
      const ktxTranscoderRequest: KTXTranscodeCubeRequest = {
        type: "transcodeCube",
        param,
      };
      worker.postMessage(ktxTranscoderRequest);
      worker.onmessage = (event: MessageEvent<KTXTranscodeCubeResponse>) => {
        resolve(event.data);
        cleanup();
      };
      worker.onerror = (event) => {
        reject(event.error);
        cleanup();
      };
    });
    return promise;
  }
}
type KTXTranscodeParam = {
  ktx2: Uint8Array,
  type: "rgba" | "bc1" | "bc3" | "bc5"
}
type KTXTranscodeCubeParam = {
  ktx2: Uint8Array,
  type: "bc6h"
}
type KTXTranscodeRequest = {
  type: "transcode",
  param: KTXTranscodeParam
}
type KTXTranscodeCubeRequest = {
  type: "transcodeCube",
  param: KTXTranscodeCubeParam
}
type KTXTranscoderRequest = KTXTranscodeRequest | KTXTranscodeCubeRequest;
type KTXTranscodeResponse = ReturnType<typeof KTXTranscoder.prototype.transcode>;
type KTXTranscodeCubeResponse = ReturnType<typeof KTXTranscoder.prototype.transcodeCube>;
self.onmessage = async (event: MessageEvent<KTXTranscoderRequest>) => {
  const { type, param } = event.data;
  const transcoder = KTXTranscoder.getInstance();
  await transcoder.init();

  if(type === "transcode"){
    const result: KTXTranscodeResponse = transcoder.transcode(param);
    self.postMessage(result, result.map(item => item.compressed.buffer));
  }
  else if(type === "transcodeCube"){
    const result: KTXTranscodeCubeResponse = transcoder.transcodeCube(param);
    const transferables: Transferable[] = [];
    for(const item1 of result){
      for(const item2 of item1){
        transferables.push(item2.compressed.buffer);
      }
    }
    self.postMessage(result, transferables);
  }
}
