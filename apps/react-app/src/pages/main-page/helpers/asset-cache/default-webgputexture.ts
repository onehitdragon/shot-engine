import { WebGPUTexture } from "../resource-manager-helper/WebGPUTexture";

export class DefaultWebGPUTexture{
  private static _instance: DefaultWebGPUTexture;
  static getInstance(){
    if(!this._instance) this._instance = new DefaultWebGPUTexture();
    return this._instance;
  }
  private _defaultWhite: WebGPUTexture;
  private _defaultNormal: WebGPUTexture;
  public get defaultWhite(){ return this._defaultWhite; }
  public get defaultNormal(){ return this._defaultNormal; }
  private constructor(){
    this._defaultWhite = WebGPUTexture.CreateWithColor(new Uint8Array([255, 255, 255, 255]));
    this._defaultNormal = WebGPUTexture.CreateWithColor(new Uint8Array([128, 128, 255, 255]));
  }
}