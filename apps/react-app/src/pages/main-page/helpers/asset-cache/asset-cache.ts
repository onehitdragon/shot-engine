import type { Asset, AssetManager, AssetType, FontAsset, HdrAsset, ImageAsset, MaterialAsset, MeshAsset } from "@shot-engine/types";
import { WebGPUMesh } from "../resource-manager-helper/WebGPUMesh";
import { WebglTexture } from "../resource-manager-helper/WebglTexture";
import { WebglTextureCube } from "../resource-manager-helper/WebglTextureCube";
import { WebglTextureLUT } from "../resource-manager-helper/WebglTextureLUT";
import { WebglTextureAtlas } from "../resource-manager-helper/WebglTextureAtlas";
import { WebGPUMaterial } from "../resource-manager-helper/WebGPUMaterial";
import { WebGPUSimpleMaterial } from "../resource-manager-helper/WebGPUSimpleMaterial";

type AssetCacheItem = {
    assetInfo: AssetManager.AssetInfo,
    asset?: Asset,
    gpuResource?: {
        webGpuMeshes?: WebGPUMesh[], // per primitive per webgpumesh
        webGpuMaterial?: WebGPUMaterial

        webglTexture?: WebglTexture,
        hdr?: {
            enviromentMap?: WebglTextureCube,
            irradianceMap?: WebglTextureCube,
            prefilterMap?: WebglTextureCube,
            brdfLUT?: WebglTextureLUT
        }
        webglTextureAtlas?: WebglTextureAtlas
    }
}
type AssetCacheState = {
    state: "new",
    newAssetCache: AssetCacheItem
} | {
    state: "updated",
    updatedAssetCache: AssetCacheItem
} | {
    state: "deleted",
    deletedCacheItem: AssetCacheItem
} | {
    state: "none"
}
export class AssetCache{
    private static _instance: AssetCache;
    static getInstance(){
        if(!this._instance) this._instance = new AssetCache();
        return this._instance;
    }
    private map: Map<string, AssetCacheItem>;
    private usedKeys: Set<string>;
    private constructor(){
        this.map = new Map();
        this.usedKeys = new Set<string>();
    }
    public async createAssetCache(uuid: string, type: AssetType){
        let curAssetCache = this.map.get(uuid);
        let state: AssetCacheState;
        if(!curAssetCache){
            const assetInfo = await window.api.assetManager.getAssetInfoFromUuid(uuid);
            if(!assetInfo){
                state = { state: "none" };
            }
            else{
                const asset = await window.api.assetManager.getAssetFromUuid(uuid, type);
                const newAssetCache = { assetInfo, asset }
                this.map.set(uuid, newAssetCache);
                state = { state: "new", newAssetCache };
            }
        }
        else{
            if(this.usedKeys.has(uuid)){
                state = { state: "none" };
            }
            else{
                const assetInfo = await window.api.assetManager.getAssetInfoFromUuid(uuid);
                if(!assetInfo){
                    state = { state: "deleted", deletedCacheItem: curAssetCache };
                }
                else{
                    state = { state: "none" };
                    if(curAssetCache.assetInfo.hash !== assetInfo.hash){
                        const asset = await window.api.assetManager.getAssetFromUuid(uuid, type);
                        curAssetCache.asset = asset;
                        curAssetCache.assetInfo = assetInfo;
                        state = { state: "updated", updatedAssetCache: curAssetCache };
                    }
                    if(curAssetCache.assetInfo.property !== assetInfo.property){
                        curAssetCache.assetInfo = assetInfo;
                        state = { state: "updated", updatedAssetCache: curAssetCache };
                    }
                }
            }
        }
        this.usedKeys.add(uuid);

        if(state.state === "none"){
            return curAssetCache;
        }
        if(state.state === "new"){
            await this._createGpuResoure(state.newAssetCache);
            return state.newAssetCache;
        }
        if(state.state === "updated"){
            this._disposeGpuResoure(state.updatedAssetCache);
            await this._createGpuResoure(state.updatedAssetCache);
            return state.updatedAssetCache;
        }
        if(state.state === "deleted"){
            this._disposeGpuResoure(state.deletedCacheItem);
            return;
        }
    }
    private async _createGpuResoure(assetCacheItem: AssetCacheItem){
        const type = assetCacheItem.assetInfo.type;
        if(type === "mesh"){
            assetCacheItem.gpuResource = {
                webGpuMeshes: this._createWebGpuMeshes(assetCacheItem)
            }
        }
        if(type === "material"){
            assetCacheItem.gpuResource = {
                webGpuMaterial: this._createWebGpuMaterial(assetCacheItem)
            }
        }
        if(type === "image"){
            assetCacheItem.gpuResource = {
                // webglTexture: await this._createWebglTexture(assetCacheItem)
            }
        }
        if(type === "hdr"){
            assetCacheItem.gpuResource = {
                // hdr: this._createHdr(assetCacheItem)
            }
        }
        if(type === "font"){
            assetCacheItem.gpuResource = {
                // webglTextureAtlas: this._createWebglTextureAtlas(assetCacheItem)
            }
        }
    }
    private _createWebGpuMeshes(assetCacheItem: AssetCacheItem){
        const meshAsset = assetCacheItem.asset as MeshAsset | undefined;
        if(!meshAsset) return;
        const webGpuMeshes: WebGPUMesh[] = [];
        for(const prim of meshAsset.primitives){
            webGpuMeshes.push(new WebGPUMesh(prim, assetCacheItem.assetInfo.name));
        }
        return webGpuMeshes;
    }
    private _createWebGpuMaterial(assetCacheItem: AssetCacheItem){
        const materialAsset = assetCacheItem.asset as MaterialAsset | undefined;
        if(!materialAsset) return;
        const { matType } = materialAsset;
        if(matType === "simple"){
            return new WebGPUSimpleMaterial(materialAsset);
        }
        else if(matType === "pbr"){
            
        }
    }
    private async _createWebglTexture(assetCacheItem: AssetCacheItem){
        // const imageAsset = assetCacheItem.asset as ImageAsset | undefined;
        // if(!imageAsset) return;
        // const assetInfo = assetCacheItem.assetInfo;
        // const webglTexture = await WebglTexture.Create(
        //     this._gl, imageAsset, JSON.parse(assetInfo.property)
        // );
        // return webglTexture;
    }
    private _createHdr(assetCacheItem: AssetCacheItem){
        // const hdrAsset = assetCacheItem.asset as HdrAsset | undefined;
        // if(!hdrAsset) return;
        // const enviromentMap = new WebglTextureCube(
        //     this._gl,
        //     [
        //         {
        //             level: 0,
        //             faces: [
        //                 hdrAsset.enviromentMap.right,
        //                 hdrAsset.enviromentMap.left,
        //                 hdrAsset.enviromentMap.top,
        //                 hdrAsset.enviromentMap.bottom,
        //                 hdrAsset.enviromentMap.font,
        //                 hdrAsset.enviromentMap.back,
        //             ]
        //         }
        //     ]
        // );
        // const irradianceMap = new WebglTextureCube(
        //     this._gl,
        //     [
        //         {
        //             level: 0,
        //             faces: [
        //                 hdrAsset.irradianceMap.right,
        //                 hdrAsset.irradianceMap.left,
        //                 hdrAsset.irradianceMap.top,
        //                 hdrAsset.irradianceMap.bottom,
        //                 hdrAsset.irradianceMap.font,
        //                 hdrAsset.irradianceMap.back,
        //             ]
        //         }
        //     ]
        // );
        // const prefilterMap = new WebglTextureCube(
        //     this._gl,
        //     hdrAsset.prefilterMap.mipMaps.map((mipMap, i) => {
        //         return {
        //             level: i,
        //             faces: [
        //                 mipMap.right,
        //                 mipMap.left,
        //                 mipMap.top,
        //                 mipMap.bottom,
        //                 mipMap.font,
        //                 mipMap.back,
        //             ]
        //         }
        //     }),
        //     {
        //         MIN: this._gl.LINEAR_MIPMAP_LINEAR
        //     }
        // );
        // const brdfLUT = new WebglTextureLUT(this._gl, hdrAsset.brdfLUT);

        // return {
        //     enviromentMap,
        //     irradianceMap,
        //     prefilterMap,
        //     brdfLUT
        // };
    }
    private _createWebglTextureAtlas(assetCacheItem: AssetCacheItem){
        // const fontAsset = assetCacheItem.asset as FontAsset | undefined;
        // if(!fontAsset) return;
        // const webglTextureAtlas = new WebglTextureAtlas(this._gl, fontAsset);
        // return webglTextureAtlas;
    }
    private _disposeGpuResoure(assetCacheItem?: AssetCacheItem){
        assetCacheItem?.gpuResource?.webGpuMeshes?.forEach(e => e.dispose());
        assetCacheItem?.gpuResource?.webGpuMaterial?.dispose();

        assetCacheItem?.gpuResource?.webglTexture?.dispose();
        assetCacheItem?.gpuResource?.hdr?.enviromentMap?.dispose();
        assetCacheItem?.gpuResource?.hdr?.irradianceMap?.dispose();
        assetCacheItem?.gpuResource?.hdr?.prefilterMap?.dispose();
        assetCacheItem?.gpuResource?.hdr?.brdfLUT?.dispose();
        assetCacheItem?.gpuResource?.webglTextureAtlas?.dispose();
    }
    public getAssetCache(uuid: string){
        return this.map.get(uuid);
    }
    public getMeshAssetCache(uuid: string){
        const asset = this.map.get(uuid)?.asset;
        if(!asset) return;
        return asset as MeshAsset;
    }
    public getMaterialAssetCache(uuid: string){
        const asset = this.map.get(uuid)?.asset;
        if(!asset) return;
        return asset as MaterialAsset;
    }
    public getWebGpuMeshes(uuid: string){
        return this.map.get(uuid)?.gpuResource?.webGpuMeshes;
    }
    public getWebGpuMaterial(uuid: string){
        return this.map.get(uuid)?.gpuResource?.webGpuMaterial;
    }
    public getWebglTexture(uuid: string){
        return this.map.get(uuid)?.gpuResource?.webglTexture;
    }
    public getHdr(uuid: string){
        return this.map.get(uuid)?.gpuResource?.hdr;
    }
    public getWebglTextureAtlas(uuid: string){
        return this.map.get(uuid)?.gpuResource?.webglTextureAtlas;
    }
    public deleteUnused(){
        const deleteKeys: string[] = [];
        for(const [key] of this.map){
            if(!this.usedKeys.has(key)) deleteKeys.push(key);
        }
        for(const deleteKey of deleteKeys){
            this._disposeGpuResoure(this.map.get(deleteKey));
            this.map.delete(deleteKey);
        }
        this.usedKeys.clear();
    }
    public getReport(){
        const assetInfosByType = new Map<AssetType, AssetCacheItem["assetInfo"][]>();
        for(const assetCacheItem of this.map.values()){
            const { assetInfo } = assetCacheItem;
            let existed = assetInfosByType.get(assetInfo.type);
            if(!existed){
                existed = [assetInfo];
                assetInfosByType.set(assetInfo.type, existed);
            }
            else{
                existed.push(assetInfo);
            }
        }
        return {
            assetInfosByType
        }
    }
}
