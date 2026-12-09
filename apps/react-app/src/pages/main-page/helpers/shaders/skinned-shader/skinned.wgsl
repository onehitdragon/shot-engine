struct VertexInfo{
  stride: u32,
  positionOffset: u32,
  normalOffset: u32,
  tangentOffset: u32,
};
struct VertexSkinned{
  joint: vec4u,
  weight: vec4f,
};

var<immediate> vertexCount: u32;
const vertexInfo = VertexInfo(10u, 0u, 3u, 6u);
@group(0) @binding(0) var<storage> vertexData: array<f32>;
@group(0) @binding(1) var<storage> vertexSkinnedData: array<VertexSkinned>;
@group(0) @binding(2) var<storage> skinMatrices: array<mat4x4f>;
@group(0) @binding(3) var<storage, read_write> vertexDataOut: array<f32>;

fn getPosition(index: u32) -> vec3f{
  var offset = vertexInfo.stride * index + vertexInfo.positionOffset;
  var position = vec3f(vertexData[offset], vertexData[offset + 1u], vertexData[offset + 2u]);
  return position;
}
fn getNormal(index: u32) -> vec3f{
  var offset = vertexInfo.stride * index + vertexInfo.normalOffset;
  var normal = vec3f(vertexData[offset], vertexData[offset + 1u], vertexData[offset + 2u]);
  return normal;
}
fn getTangent(index: u32) -> vec4f{
  var offset = vertexInfo.stride * index + vertexInfo.tangentOffset;
  var tangent = vec4f(
    vertexData[offset], vertexData[offset + 1u], vertexData[offset + 2u], vertexData[offset + 3u]
  );
  return tangent;
}
fn getJoint(index: u32) -> vec4u{
  var joint = vertexSkinnedData[index].joint;
  return joint;
}
fn getWeight(index: u32) -> vec4f{
  var weight = vertexSkinnedData[index].weight;
  return weight;
}
fn setPosition(index: u32, position: vec3f){
  var offset = vertexInfo.stride * index + vertexInfo.positionOffset;
  vertexDataOut[offset] = position.x;
  vertexDataOut[offset + 1u] = position.y;
  vertexDataOut[offset + 2u] = position.z;
}
fn setNormal(index: u32, normal: vec3f){
  var offset = vertexInfo.stride * index + vertexInfo.normalOffset;
  vertexDataOut[offset] = normal.x;
  vertexDataOut[offset + 1u] = normal.y;
  vertexDataOut[offset + 2u] = normal.z;
}
fn setTangent(index: u32, tangent: vec4f){
  var offset = vertexInfo.stride * index + vertexInfo.tangentOffset;
  vertexDataOut[offset] = tangent.x;
  vertexDataOut[offset + 1u] = tangent.y;
  vertexDataOut[offset + 2u] = tangent.z;
  vertexDataOut[offset + 3u] = tangent.w;
}

@compute @workgroup_size(64)
fn csMain(@builtin(global_invocation_id) globalId: vec3u){
  var index = globalId.x;
  if(index >= vertexCount){
    return;
  }
  var position = getPosition(index);
  var normal = getNormal(index);
  var tangent = getTangent(index);
  var joint = getJoint(index);
  var weight = getWeight(index);

  var skinnedMatrix = 
    weight.x * (skinMatrices[joint.x]) +
    weight.y * (skinMatrices[joint.y]) +
    weight.z * (skinMatrices[joint.z]) +
    weight.w * (skinMatrices[joint.w]);
  var skinnedPosition = skinnedMatrix * vec4f(position, 1.0);
  var skinnedNormalMatrix = mat3x3f(skinnedMatrix[0].xyz, skinnedMatrix[1].xyz, skinnedMatrix[2].xyz);
  var skinnedNormal = normalize(skinnedNormalMatrix * normal);
  var skinnedTangent = vec4f(normalize(skinnedNormalMatrix * tangent.xyz), tangent.w);

  setPosition(index, skinnedPosition.xyz);
  setNormal(index, skinnedNormal);
  setTangent(index, skinnedTangent);
}
