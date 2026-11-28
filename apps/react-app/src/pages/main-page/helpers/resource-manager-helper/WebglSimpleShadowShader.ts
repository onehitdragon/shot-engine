import { WebglHelper } from "./WebglHelper";
import shadowMapVS from "../shaders/shadow-map-shader/shadowMap-vs.glsl?raw";
import shadowMapFS from "../shaders/shadow-map-shader/shadowMap-fs.glsl?raw";
import { WebglMeshVBOs } from "./WebglMeshVBOs";
import { v4 as uuidv4 } from "uuid";
import type { RenderNodeData } from "../../components/scene-tab/SceneRenderer";
import type { MeshAsset, SimpleMaterialAsset } from "@shot-engine/types";
import { Mat4 } from "@shot-engine/math";

type ShaderContext = {
  program: WebGLProgram,
  // vertex
  u_modelMat4Loc: WebGLUniformLocation,
  u_lightVPMat4Loc: WebGLUniformLocation,
  // fragment
  u_colorLoc: WebGLUniformLocation,
  u_transparentModeLoc: WebGLUniformLocation,
  u_alphaCutoffLoc: WebGLUniformLocation,
}
export class WebglSimpleShadowShader{
  private static _instance: WebglSimpleShadowShader;
  static getInstance(gl: WebGL2RenderingContext){
    if(!this._instance) this._instance = new WebglSimpleShadowShader(gl);
    return this._instance;
  }
  private _vaoId: string;
  private _skinnedVAOId: string;
  private _gl: WebGL2RenderingContext;
  private _program: ShaderContext;
  private constructor(gl: WebGL2RenderingContext){
    this._vaoId = uuidv4();
    this._skinnedVAOId = uuidv4();
    this._gl = gl;
    const shadowProgram = WebglHelper.createProgram(
      gl,
      [
        { type: gl.VERTEX_SHADER, source: shadowMapVS },
        { type: gl.FRAGMENT_SHADER, source: shadowMapFS },
      ]
    );
    this._program = {
      program: shadowProgram,
      u_modelMat4Loc: WebglHelper.getUniformLocation(gl, shadowProgram, "u_modelMat4"),
      u_lightVPMat4Loc: WebglHelper.getUniformLocation(gl, shadowProgram, "u_lightVPMat4"),
      u_transparentModeLoc: WebglHelper.getUniformLocation(gl, shadowProgram, "u_transparentMode"),
      u_alphaCutoffLoc: WebglHelper.getUniformLocation(gl, shadowProgram, "u_alphaCutoff"),
      u_colorLoc: WebglHelper.getUniformLocation(gl, shadowProgram, "u_color"),
    }
  }
  private createMeshVAO(
    gl: WebGL2RenderingContext,
    primitive: MeshAsset["primitives"][0],
    meshVBOs: WebglMeshVBOs,
  ){
    const { position, normal, uv, tangent, joint, weight } = primitive.attribute;
    const vbos = meshVBOs;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
      vbos.bindVertexVBO();
      const stride = position.itemSize + normal.itemSize + uv.itemSize + tangent.itemSize + joint.itemSize + weight.itemSize;
      gl.vertexAttribPointer(0, 3, position.type, position.normalized, stride, 0);
      gl.enableVertexAttribArray(0);
      vbos.bindIndexVBO();
    gl.bindVertexArray(null);
    return vao;
  }
  private renderMesh(renderNodeData: RenderNodeData, lightVPMat4: Mat4){
    const { primitive, materialAsset, transforms, gpuResource } = renderNodeData;
    const { webglMesh } = gpuResource;
    const { modelMat4 } = transforms;
    const { transparent, alphaCutoff, color } = materialAsset as SimpleMaterialAsset;

    // get vao
    const vao = webglMesh.getMeshVAO(this._vaoId, this.createMeshVAO);

    // set uniforms
    const gl = this._gl;
    const shaderContext = this._program;
    const { program, u_modelMat4Loc, u_lightVPMat4Loc, u_transparentModeLoc, u_alphaCutoffLoc, u_colorLoc } = shaderContext;
    gl.useProgram(program);
    gl.uniformMatrix4fv(u_modelMat4Loc, false, modelMat4.values);
    gl.uniformMatrix4fv(u_lightVPMat4Loc, false, lightVPMat4.values);
    if(transparent === "opaque") gl.uniform1i(u_transparentModeLoc, 0);
    else if(transparent === "mask") gl.uniform1i(u_transparentModeLoc, 1);
    else gl.uniform1i(u_transparentModeLoc, 2);
    gl.uniform1f(u_alphaCutoffLoc, alphaCutoff);
    gl.uniform4fv(u_colorLoc, color.values);

    // render
    gl.bindVertexArray(vao);
      gl.drawElements(primitive.drawMode, primitive.indexCount, primitive.indexType, 0);
    gl.bindVertexArray(null);
  }
  public render(renderNodeData: RenderNodeData, lightVPMat4: Mat4){
    const { rendererComponent } = renderNodeData;
    if(rendererComponent.type === "MeshRenderer"){
      this.renderMesh(renderNodeData, lightVPMat4);
    }
    else if(rendererComponent.type === "SkinnedMeshRenderer"){
      // const vao = webglMesh.getMeshVAO(this._skinnedVAOId, this.createSkinnedMeshVAO);
      // this.renderSkinMesh(renderNodeData, vao);
    }
  }
}