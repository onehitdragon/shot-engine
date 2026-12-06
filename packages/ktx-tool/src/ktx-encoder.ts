import BASIS, { type BasisModule } from "./basis_encoder/basis_encoder.js";
import fs from "fs/promises";
import sharp from "sharp";
import { type Addon } from "./addon-type.js";

importAddon();

async function importAddon(){
  let plat = "";
  if(process.platform === "win32") plat = "windows";
  if(process.platform === "linux") plat = "linux";
  if(process.platform === "darwin") plat = "macosx";
  const arch = process.arch;
  const suffix = `${plat}-${arch}`;

  const addon = await import(`./prebuilds/ktx-encoder-${suffix}.node`);
  return addon.default as Addon;
}

/** nodejs only */
export class KTXEncoder{
  private static _instance: KTXEncoder;
  public static getInstance(){
    if(!this._instance){
      this._instance = new KTXEncoder();
    }
    return this._instance;
  }
  private _inited: boolean;
  private _addon?: Addon;
  private _options = {
    quality: 100,
    effort: 0
  };
  private constructor(){
    this._inited = false;
  }
  public async init(){
    if(this._inited) return;
    this._addon = await importAddon();
    this._inited = true;
  }
  /**
   * @param imagePath full path of image
   * @param sRGB true for sRGB, false for Linear
   * @param genMipmap
   */
  public async encodeTexture(
    rgbaRaw: Uint8Array,
    width: number,
    height: number,
    sRGB: boolean,
    genMipmap: boolean,
    flipY: boolean
  ){
    if(!this._inited) throw "call init() before call this function";
    if(!this._addon) throw "fail to init this._addon";

    const outBuffer = await this._addon.encodeLdrImage(
      {
        data: rgbaRaw,
        width,
        height
      },
      {
        quality: this._options.quality,
        effort: this._options.effort,
        srgb: sRGB,
        mipmapGen: genMipmap,
        yFlip: flipY
      }
    )
    return outBuffer;
  }

  /**
   * 
   * @param imagePath full path of image
   * @param genMipmap
   */
  public async encodeNormalMap(
    rgbaRaw: Uint8Array,
    width: number,
    height: number,
    genMipmap: boolean,
    flipY: boolean
  ){
    if(!this._inited) throw "call init() before call this function";
    if(!this._addon) throw "fail to init this._basisModule";

    // swap y -> alpha
    for(let i = 3; i < rgbaRaw.length; i += 4){
      rgbaRaw[i] = rgbaRaw[i - 2];
    }

    // encode
    const outBuffer = await this._addon.encodeLdrImage(
      {
        data: rgbaRaw,
        width,
        height
      },
      {
        quality: this._options.quality,
        effort: this._options.effort,
        normal: true,
        mipmapGen: genMipmap,
        yFlip: flipY
      }
    )
    return outBuffer;
  }

  /**
   * 
   * @param imagePath full path of image
   * @param genMipmap
   */
  public async encodeHdrCube(
    imageDatas: Float32Array[],
    resolution: number,
    sRGB: boolean,
    genMipmap: boolean,
    flipY: boolean
  ){
    if(!this._inited) throw "call init() before call this function";
    if(!this._addon) throw "fail to init this._basisModule";

    // encode
    const outBuffer = await this._addon.encodeHdrCubeImage(
      {
        hdrImages: imageDatas,
        width: resolution,
        height: resolution,
      },
      {
        quality: this._options.quality,
        effort: this._options.effort,
        srgb: sRGB,
        mipmapGen: genMipmap,
        yFlip: flipY
      }
    )
    return outBuffer;
  }
}

async function main(){
  console.log("main..........aaaa......");

  const imagePath = "./test/brickwall.jpg";
  const ktx2Path = "./test/brickwall.ktx2";

  const imageSharp = sharp(imagePath);
  const { width, height } = await imageSharp.metadata();
  const imageRawBuffer = await imageSharp.ensureAlpha().raw().toBuffer();

  const addon = await importAddon();
  const outBuffer = await addon.encodeLdrImage(
    // imagePath
    {
      data: imageRawBuffer,
      width,
      height
    },
    {
      srgb: true,
      mipmapGen: true,
      debug: false
    }
  )
  await fs.writeFile(ktx2Path, outBuffer);
}
async function main2(){
  console.log("main hdr..........aaaa......");

  const imagePath = "./test/brickwall.jpg";
  const ktx2Path = "./test/brickwall.ktx2";

  const imageSharp = sharp(imagePath);
  const { width, height } = await imageSharp.metadata();
  const imageRawBuffer = await imageSharp.ensureAlpha().raw().toBuffer();

  const addon = await importAddon();
  const outBuffer = await addon.encodeHdrCubeImage(
    {
      width: 5,
      height: 5,
      hdrImages: [
        new Float32Array(25*4), new Float32Array(25*4), new Float32Array(25*4),
        new Float32Array(25*4), new Float32Array(25*4), new Float32Array(25*4)
      ]
    },
    {
      srgb: true,
      mipmapGen: true,
      debug: false
    }
  );
  await fs.writeFile(ktx2Path, outBuffer);
}

// main2();
