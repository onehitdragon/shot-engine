import type { MeshAssetInspector } from "../../../../global-state/slices/inspector-slice";
import { TextRow } from "./components";

export function MeshAssetInspector(props: { inspector: MeshAssetInspector }){
    const { assetInfo } = props.inspector;
    return (
        <div className="p-1 overflow-auto scrollbar-thin flex flex-1 flex-col">
            <TextRow label="Id" content={assetInfo.uuid}/>
            <Mesh inspector={props.inspector}/>
        </div>
    );
}
function Mesh(props: { inspector: MeshAssetInspector }){
    const { meshAsset } = props.inspector;
    const { primitives, invBindPoseMatrices } = meshAsset;

    return (
        <div className="flex flex-col">
            <span className="text-white text-sm font-bold">Mesh</span>
            {
                primitives.map((prim, index) => {
                    const { position, normal, uv, tangent, weight, joint } = prim.attribute;
                    const { indexType, indexCount, drawMode, aabb } = prim;
                    return <div key={index} className="flex flex-col ml-2">
                        <span className="text-white text-sm">Primitive index: {index}</span>
                        <div key={index} className="flex flex-col ml-2">
                            <span className="text-white text-sm">Attribute</span>
                            <span className="text-white text-sm">
                                - position: {position.type} ({position.count})
                            </span>
                            <span className="text-white text-sm">
                                - normal: {normal.type} ({normal.count})
                            </span>
                            <span className="text-white text-sm">
                                - uv: {uv.type} ({uv.count})
                            </span>
                            <span className="text-white text-sm">
                                - tangent: {tangent.type} ({tangent.count})
                            </span>
                            <span className="text-white text-sm">
                                - weight: {weight.type} ({weight?.count})
                            </span>
                            <span className="text-white text-sm">
                                - joint: {joint.type} ({joint?.count})
                            </span>
                        </div>
                        <span className="text-white text-sm">- vertexCount: {position.count}</span>
                        <span className="text-white text-sm">- indexCount: {indexCount}</span>
                        <span className="text-white text-sm">- indexType: {indexType}</span>
                        <span className="text-white text-sm">- drawMode: {drawMode}</span>
                        <span className="text-white text-sm">- aabb: {JSON.stringify(aabb)}</span>
                    </div>
                })
            }
            <span className="text-white text-sm font-bold">Other</span>
            <div className="flex flex-col ml-2">
                <span className="text-white text-sm">- invBindPoseMatrices: {invBindPoseMatrices.length / 16}</span>
            </div>
        </div>
    );
}
