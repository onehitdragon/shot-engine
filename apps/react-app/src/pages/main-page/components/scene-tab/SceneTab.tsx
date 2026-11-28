import { useAppSelector } from "../../../../global-state/hooks";
import { CameraMovement } from "./CameraMovement";
import { Gizmo } from "./Gizmo";
import { SceneWindow } from "./SceneWindow";
// import { TestRenderer } from "./test/test";

export function SceneTab(){
    const projectPaths = useAppSelector(state => state.folderManager.projectPaths);

    return (
        projectPaths && <>
            <SceneWindow />
            <CameraMovement />
            <Gizmo />
        </>
    );
}
