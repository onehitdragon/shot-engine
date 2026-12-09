import { WebGPUSkinnedMesh } from "../resource-manager-helper/WebGPUSkinnedMesh";
import { WebGPUMesh } from "../resource-manager-helper/WebGPUMesh";

type CacheItem = {
  used: boolean,
  value: WebGPUSkinnedMesh,
}
export class WebGPUSkinnedMeshCache{
  private static _instance: WebGPUSkinnedMeshCache;
  static getInstance(){
    if(!this._instance) this._instance = new WebGPUSkinnedMeshCache();
    return this._instance;
  }
  private _cache: Map<string, Map<string, CacheItem>>
  private constructor(){
    this._cache = new Map();
  }
  public createWebGPUSkinnedMesh(
    primitiveId: string,
    webGpuMesh: WebGPUMesh,
    objectId: string,
    objectName?: string,
  ){
    let cacheItemMap = this._cache.get(primitiveId);
    if(!cacheItemMap){
      cacheItemMap = new Map();
      this._cache.set(primitiveId, cacheItemMap);
    }
    let cacheItem = cacheItemMap.get(objectId);
    if(!cacheItem){
      cacheItem = {
        used: true,
        value: new WebGPUSkinnedMesh(webGpuMesh, objectName),
      }
      cacheItemMap.set(objectId, cacheItem);
    }
    else{
      cacheItem.used = true;
    }
    return cacheItem.value;
  }
  public deleteUnused(){
    const removedPrimitiveIds: string[] = [];
    for(const [primitiveId, cacheItemMap] of this._cache){
      const removedObjectIds: string[] = [];
      for(const [objectId, cacheItem] of cacheItemMap){
        if(!cacheItem.used){
          cacheItem.value.dispose();
          removedObjectIds.push(objectId);
        }
        else cacheItem.used = false;
      }
      for(const removedObjectId of removedObjectIds){
        cacheItemMap.delete(removedObjectId);
      }
      if(cacheItemMap.size === 0) removedPrimitiveIds.push(primitiveId);
    }
    for(const removedPrimitiveId of removedPrimitiveIds){
      this._cache.delete(removedPrimitiveId);
    }
  }
}