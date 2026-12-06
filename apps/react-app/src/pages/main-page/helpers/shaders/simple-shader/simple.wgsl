struct Camera{
  vp: mat4x4f,
  proj: mat4x4f,
  view: mat4x4f,
  position: vec3f
};
struct Instance{
  model: mat4x4f,
  normal: mat3x3f
};
struct DirectLight{
  color: vec3f,
  intensity: f32,
  dir: vec3f,
  hasLight: u32,
  hasShadow: u32,
  bias: f32,
  normalBias: f32,
  cascadeFar: vec4f,
  cascadeRadius: vec4f,
  cascadeVPs: array<mat4x4f, 4>,
};
struct SpotLight {
  color: vec3f,
  intensity: f32,
  dir: vec3f,
  innerAngle: f32,
  pos: vec3f,
  outerAngle: f32,
  radius: f32,
  hasShadow: u32,
  bias: f32,
  normalBias: f32,
  spotVP: mat4x4f,
  spotView: mat4x4f,
  spotProj: mat4x4f,
};
struct Light{
  directLight: DirectLight,
  spotLights: array<SpotLight, 16>,
  spotLightCount: u32,
};
struct VSInput{
  @location(0) position: vec3f,
  @location(1) normal: vec3f,
  @builtin(instance_index) instanceIdx: u32
};
struct VSOutput{
  @builtin(position) position: vec4f,
  @location(0) worldPosition: vec3f,
  @location(1) worldNormal: vec3f,
};

@group(0) @binding(0) var<uniform> camera: Camera;
@group(0) @binding(1) var<storage, read> instances: array<Instance>;

@vertex
fn vsMain(vsInput: VSInput) -> VSOutput {
  var instance = instances[vsInput.instanceIdx];
  var vsOutput: VSOutput;
  var worldPosition = instance.model * vec4f(vsInput.position, 1.0);
  vsOutput.position = camera.vp * worldPosition;
  vsOutput.worldPosition = worldPosition.xyz;
  vsOutput.worldNormal = instance.normal * vsInput.normal;
  return vsOutput;
}

const TRANSPARENT_OPAQUE: u32 = 0u;
const TRANSPARENT_MASK: u32 = 1u;
const TRANSPARENT_BLEND: u32 = 2u;

struct Material{
  color: vec4f,
  transparentMode: u32,
  alphaCutoff: f32,
};

@group(0) @binding(2) var<uniform> light: Light;
@group(0) @binding(3) var directShadowMap: texture_depth_2d_array;
@group(0) @binding(4) var directSampler: sampler_comparison;
@group(0) @binding(5) var spotShadowMap: texture_depth_2d_array;
@group(0) @binding(6) var spotSampler: sampler_comparison;
@group(1) @binding(0) var<uniform> material: Material;

@fragment
fn fsMain(vsOutput: VSOutput) -> @location(0) vec4f {
  // alpha
  var alpha = material.color.a;
  if(material.transparentMode == TRANSPARENT_OPAQUE){
    alpha = 1.0;
  }
  else if(material.transparentMode == TRANSPARENT_MASK){
    if(alpha < material.alphaCutoff){
      discard;
    }
    alpha = 1.0;
  }

  // color
  var N = normalize(vsOutput.worldNormal);
  var directLight = directLightCalc(vsOutput.worldPosition, N);
  var spotLight = spotLightCalc(vsOutput.worldPosition, N);
  var color = material.color.rgb * (directLight + spotLight);
  color = postprocess(color);

  return vec4f(color, alpha);
}

fn postprocess(color: vec3f) -> vec3f{
  // reinhard tone mapping
  var output = color / (color + vec3f(1.0));

  // gamma correction
  var gamma = 2.2;
  output = pow(output, vec3f(1.0/gamma));

  return output;
}
fn directLightCalc(fragWorldPosition: vec3f, N: vec3f) -> vec3f{
  if(light.directLight.hasLight == 0u){
    return vec3f(0.0);
  }
  var L = normalize(-light.directLight.dir);
  var NoL = max(dot(N, L), 0.0);
  var diffuse = NoL * light.directLight.color * light.directLight.intensity;
  var shadow = directShadowTest(fragWorldPosition, NoL, N);
  return diffuse * shadow;
}
fn directShadowTest(fragWorldPosition: vec3f, NoL: f32, N: vec3f) -> f32 {
  var directLight = light.directLight;
  if(directLight.hasShadow == 0u){
    return 1.0;
  }

  // get layer index
  var fragViewPosition = camera.view * vec4f(fragWorldPosition, 1.0);
  var zValue = abs(fragViewPosition.z);
  var layerIndex = -1;
  for(var j = 0; j < 4; j++){
    if(zValue < directLight.cascadeFar[j]){
      layerIndex = j;
      break;
    }
  }
  if(layerIndex == -1){ // for zValue too large
    return 1.0;
  }

  //
  var textureResolution = f32(textureDimensions(directShadowMap).x);
  var radius = directLight.cascadeRadius[layerIndex];
  var texelWorldSize = (2 * radius) / textureResolution;

  //
  var angleScale = clamp(1.0 - NoL, 0.0, 1.0);

  //
  var normalOffsetScale = directLight.normalBias * texelWorldSize * angleScale;
  normalOffsetScale = max(normalOffsetScale, directLight.bias * texelWorldSize);
  var fragWorldPositionOffset = fragWorldPosition + N * normalOffsetScale;

  // sample
  var fragClipLight = directLight.cascadeVPs[layerIndex] * vec4f(fragWorldPositionOffset, 1.0);
  var fragNdcLight = fragClipLight.xyz / fragClipLight.w; // perpective divide
  var fragUV = vec2f(
    fragNdcLight.x * 0.5 + 0.5,
    -fragNdcLight.y * 0.5 + 0.5
  ); // map to uv [0,1] top-left
  
  return textureSampleCompareLevel(
    directShadowMap, directSampler, fragUV, layerIndex, fragNdcLight.z
  );
}
fn spotLightCalc(fragWorldPosition: vec3f, N: vec3f) -> vec3f{
  var out = vec3f(0.0);
  for(var i = 0u; i < light.spotLightCount; i++){
    var spotLight = light.spotLights[i];
    var L = normalize(spotLight.pos - fragWorldPosition);
    var theta = dot(L, -spotLight.dir);
    if(theta < spotLight.outerAngle){ continue; }
    var angleIntensity = clamp(
      (theta - spotLight.outerAngle) / (spotLight.innerAngle - spotLight.outerAngle), 0.0, 1.0
    );
    var d = distance(spotLight.pos, fragWorldPosition);
    var distanceIntensity = lightAttenuation(spotLight.intensity, d, spotLight.radius);
    var NoL = max(dot(N, L), 0.0);
    var diffuse = NoL * spotLight.color * angleIntensity * distanceIntensity;
    var shadow = spotLightShadowTest(i, fragWorldPosition, NoL, N);
    out += diffuse * shadow;
  }
  return out;
}
fn spotLightShadowTest(index: u32, fragWorldPosition: vec3f, NoL: f32, N: vec3f) -> f32{
  var spotLight = light.spotLights[index];
  if(spotLight.hasShadow == 0u){
    return 1.0;
  }

  //
  var textureResolution = f32(textureDimensions(spotShadowMap).x);
  var fragViewLight = spotLight.spotView * vec4f(fragWorldPosition, 1.0);
  var d = abs(fragViewLight.z);
  var texelWorldSize = (2.0 * d) / (textureResolution * spotLight.spotProj[1][1]);

  //
  var angleScale = clamp(1.0 - NoL, 0.0, 1.0);

  //
  var normalOffsetScale = spotLight.normalBias * texelWorldSize * angleScale;
  normalOffsetScale = max(normalOffsetScale, spotLight.bias * texelWorldSize);
  var fragWorldPositionOffset = fragWorldPosition + N * normalOffsetScale;

  // sample
  var fragClipLight = spotLight.spotVP * vec4f(fragWorldPositionOffset, 1.0);
  var fragNdcLight = fragClipLight.xyz / fragClipLight.w; // perpective divide
  var fragUV = vec2f(
    fragNdcLight.x * 0.5 + 0.5,
    -fragNdcLight.y * 0.5 + 0.5
  ); // map to uv [0,1] top-left
  
  return textureSampleCompareLevel(
    spotShadowMap, spotSampler, fragUV, index, fragNdcLight.z
  );
}
fn lightAttenuation(lightIntensity: f32, d: f32, r: f32) -> f32{
  var t = clamp(1.0 - d / r, 0.0, 1.0);
  return (lightIntensity / (1.0 + d * d)) * t;
}
