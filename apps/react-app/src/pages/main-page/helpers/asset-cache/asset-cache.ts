import type { Asset, AssetManager, AssetType, HdrAsset, ImageAsset, MaterialAsset, MeshAsset } from "@shot-engine/types";
import { WebGPUMesh } from "../resource-manager-helper/WebGPUMesh";
import { WebglTextureAtlas } from "../resource-manager-helper/WebglTextureAtlas";
import { WebGPUMaterial } from "../resource-manager-helper/WebGPUMaterial";
import { WebGPUSimpleMaterial } from "../resource-manager-helper/WebGPUSimpleMaterial";
import { WebGPUSkyBoxTextures } from "../resource-manager-helper/WebGPUSkyBoxTextures";
import { WebGPUTexture } from "../resource-manager-helper/WebGPUTexture";
import { WebGPUPbrMaterial } from "../resource-manager-helper/WebGPUPbrMaterial";

type AssetCacheItem = {
    assetInfo: AssetManager.AssetInfo,
    asset?: Asset,
    gpuResource?: {
        webGpuMeshes?: WebGPUMesh[], // per primitive per webgpumesh
        webGpuMaterial?: WebGPUMaterial,
        webGpuTexture?: WebGPUTexture,
        webGPUSkyBoxTextures?: WebGPUSkyBoxTextures,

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
                        const asset = await window.api.assetManager.getAssetFromUuid(uuid, type);
                        curAssetCache.asset = asset;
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
                webGpuTexture: await this._createWebGpuTexture(assetCacheItem)
            }
        }
        if(type === "hdr"){
            assetCacheItem.gpuResource = {
                webGPUSkyBoxTextures: await this._createWebGpuSkyBoxTextures(assetCacheItem)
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
            webGpuMeshes.push(new WebGPUMesh(meshAsset, prim, assetCacheItem.assetInfo.name));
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
            return new WebGPUPbrMaterial(materialAsset);
        }
    }
    private async _createWebGpuTexture(assetCacheItem: AssetCacheItem){
        const imageAsset = assetCacheItem.asset as ImageAsset | undefined;
        if(!imageAsset) return;
        const assetInfo = assetCacheItem.assetInfo;
        const webGpuTexture = await WebGPUTexture.Create(
            imageAsset, JSON.parse(assetInfo.property)
        );
        return webGpuTexture;
    }
    private async _createWebGpuSkyBoxTextures(assetCacheItem: AssetCacheItem){
        const hdrAsset = assetCacheItem.asset as HdrAsset;
        if(!hdrAsset) return;
        return await WebGPUSkyBoxTextures.Create(hdrAsset);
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
        assetCacheItem?.gpuResource?.webGpuTexture?.dispose();
        assetCacheItem?.gpuResource?.webGPUSkyBoxTextures?.dispose();

        assetCacheItem?.gpuResource?.webglTextureAtlas?.dispose();
    }
    public getAssetCache(uuid?: string){
        if(!uuid) return;
        return this.map.get(uuid);
    }
    public getMeshAssetCache(uuid?: string){
        if(!uuid) return;
        const asset = this.map.get(uuid)?.asset;
        if(!asset) return;
        return asset as MeshAsset;
    }
    public getMaterialAssetCache(uuid?: string){
        if(!uuid) return;
        const asset = this.map.get(uuid)?.asset;
        if(!asset) return;
        return asset as MaterialAsset;
    }
    public getWebGpuMeshes(uuid?: string){
        if(!uuid) return;
        return this.map.get(uuid)?.gpuResource?.webGpuMeshes;
    }
    public getWebGpuMaterial(uuid?: string){
        if(!uuid) return;
        return this.map.get(uuid)?.gpuResource?.webGpuMaterial;
    }
    public getWebGpuTexture(uuid?: string){
        if(!uuid) return;
        return this.map.get(uuid)?.gpuResource?.webGpuTexture;
    }
    public getWebGpuSkyBoxTextures(uuid?: string){
        if(!uuid) return;
        return this.map.get(uuid)?.gpuResource?.webGPUSkyBoxTextures;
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
