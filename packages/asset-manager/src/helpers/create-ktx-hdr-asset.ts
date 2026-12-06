import { KTXEncoder } from "@shot-engine/ktx-tool/encoder";
import { AssetProperty, HdrAsset } from "@shot-engine/types";
import { readHdr } from "hdrify";
import fs from "fs-extra";
import { clamp, PI2, Rad2Deg, Vec2, Vec3, Vec4 } from "@shot-engine/math";
import sharp from "sharp";

export async function createKTXHdrAsset(hdrPath: string, property: AssetProperty.Hdr){
  const hdrAsset: HdrAsset = {
    hdrKtx2: new Uint8Array(),
    enviromentMapKtx2: new Uint8Array(),
  }

  // read hdr
  const buffer = await fs.readFile(hdrPath);
  const hdrImage = readHdr(new Uint8Array(buffer.buffer));

  // set
  hdrAsset.hdrKtx2 = await hdrToKtx2(hdrImage);
  hdrAsset.enviromentMapKtx2 = await hdrToEnvKtx2(hdrImage, property);

  return hdrAsset;
}
async function hdrToKtx2(hdrImage: { width: number, height: number, data: Float32Array }){
  // helper
  const tonemapReinhard = (x: number) => x / (1 + x);
  const gamma = (x: number) => {
    const gam = 2.2;
    return Math.pow(x, 1 / gam);
  }

  // read
  const { width, height, data } = hdrImage;
  const rawImage = new Uint8Array(width * height * 4);
  for(let y = 0; y < height; y++){
    for(let x = 0; x < width; x++){
      const idx = (y * width * 4) + (x * 4);
      rawImage[idx + 0] = gamma(tonemapReinhard(data[idx + 0])) * 255;
      rawImage[idx + 1] = gamma(tonemapReinhard(data[idx + 1])) * 255;
      rawImage[idx + 2] = gamma(tonemapReinhard(data[idx + 2])) * 255;
      rawImage[idx + 3] = 255;
    }
  }

  // write
  const ktxEncoder = KTXEncoder.getInstance();
  await ktxEncoder.init();
  const ktx2 = await ktxEncoder.encodeTexture(rawImage, width, height, true, false, false);

  return ktx2;
}
async function hdrToEnvKtx2(
  hdrImage: { width: number, height: number, data: Float32Array },
  property: AssetProperty.Hdr
){
  // calc cubemap resolution
  const n = Math.ceil(Math.log2(hdrImage.width / 4));
  const resolution = Math.pow(2, n);

  // variable
  const faces = ["font", "right", "back", "left", "top", "bottom"] as const;
  const uv = new Vec2();
  const dir = new Vec3();
  const c0 = new Vec3();
  const c1 = new Vec3();
  const c2 = new Vec3();
  const c3 = new Vec3();
  const cf = new Vec3();

  // helper
  const getHdrColor = (out: Vec3, u: number, v: number) => {
    const i2 = (v * hdrImage.width * 4) + (u * 4);
    out.values[0] = hdrImage.data[i2 + 0];
    out.values[1] = hdrImage.data[i2 + 1];
    out.values[2] = hdrImage.data[i2 + 2];
  };
  const readHdrToFaceCube = (face: typeof faces[number]) => {
    const faceImage = new Float32Array(resolution * resolution * 4);
    for(let i = 0; i < resolution; i++){
      for(let j = 0; j < resolution; j++){
        // uv center
        uv.values[0] = (j + 0.5) / resolution;
        uv.values[1] = (i + 0.5) / resolution;
        // map to [-1, 1]
        uv.values[0] = 2 * uv.values[0] - 1;
        uv.values[1] = -(2 * uv.values[1] - 1);
        // uv to dir
        if(face === "font") Vec3.Set(dir, uv.values[0], uv.values[1], 1);
        else if(face === "right") Vec3.Set(dir, 1, uv.values[1], -uv.values[0]);
        else if(face === "back") Vec3.Set(dir, -uv.values[0], uv.values[1], -1);
        else if(face === "left") Vec3.Set(dir, -1, uv.values[1], uv.values[0]);
        else if(face === "top") Vec3.Set(dir, uv.values[0], 1, -uv.values[1]);
        else if(face === "bottom") Vec3.Set(dir, uv.values[0], -1, uv.values[1]); 
        Vec3.Normalize(dir, dir);
        // dir to angle
        let theta = Math.atan2(dir.values[0], dir.values[2]);
        if(theta < 0) theta += PI2;
        const phi = Math.acos(clamp(dir.values[1], -1, 1));
        // map to uv [0, 1]
        uv.values[0] = theta / PI2;
        uv.values[1] = phi / Math.PI;
        // map to texel
        uv.values[0] = uv.values[0] * hdrImage.width - 0.5;
        uv.values[1] = uv.values[1] * hdrImage.height - 0.5;
        // bilinear filter
        const x0 = Math.floor(uv.values[0]);
        const y0 = Math.floor(uv.values[1]);
        const x1 = clamp(x0 + 1, 0, hdrImage.width - 1);
        const y1 = clamp(y0 + 1, 0, hdrImage.height - 1);
        const gx = uv.values[0] - x0;
        const gy = uv.values[1] - y0;
        getHdrColor(c0, x0, y0); getHdrColor(c1, x1, y0);
        Vec3.Lerp(c2, c0, c1, gx);
        getHdrColor(c0, x0, y1); getHdrColor(c1, x1, y1);
        Vec3.Lerp(c3, c0, c1, gx);
        Vec3.Lerp(cf, c2, c3, gy);
        // 
        const i1 = (i * resolution * 4) + (j * 4);
        faceImage[i1 + 0] = cf.values[0];
        faceImage[i1 + 1] = cf.values[1];
        faceImage[i1 + 2] = cf.values[2];
        faceImage[i1 + 3] = 1;
      }
    }
    return faceImage;
  }

  // faceImages
  const faceImages: Float32Array[] = [];
  for(const face of faces){
    const faceImage = readHdrToFaceCube(face);
    faceImages.push(faceImage);
  }

  //
  const ktxEncoder = KTXEncoder.getInstance();
  await ktxEncoder.init();
  const { sRGB, flipY, generateMipmaps } = property;
  const envKtx2 = await ktxEncoder.encodeHdrCube(faceImages, resolution, sRGB, generateMipmaps, flipY);
  
  return envKtx2;
}
