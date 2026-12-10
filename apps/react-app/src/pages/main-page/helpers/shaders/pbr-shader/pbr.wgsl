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
  @location(2) tangent: vec4f,
  @location(3) uv: vec2f,
  @builtin(instance_index) instanceIdx: u32
};
struct VSOutput{
  @builtin(position) position: vec4f,
  @location(0) worldPosition: vec3f,
  @location(1) worldNormal: vec3f,
  @location(2) worldTangent: vec3f,
  @location(3) worldBiTangent: vec3f,
  @location(4) uv: vec2f,
};

@group(0) @binding(0) var<uniform> camera: Camera;
@group(0) @binding(1) var<storage, read> instances: array<Instance>;

@vertex
fn vsMain(vsInput: VSInput) -> VSOutput {
  var instance = instances[vsInput.instanceIdx];
  var vsOutput: VSOutput;
  var worldPosition = instance.model * vec4f(vsInput.position, 1.0);
  var worldNormal = normalize(instance.normal * vsInput.normal);
  var worldTangent = normalize(instance.normal * vsInput.tangent.xyz);
  var worldBiTangent = cross(worldNormal, worldTangent) * vsInput.tangent.w;

  vsOutput.position = camera.vp * worldPosition;
  vsOutput.worldPosition = worldPosition.xyz;
  vsOutput.worldNormal = worldNormal;
  vsOutput.worldTangent = worldTangent;
  vsOutput.worldBiTangent = worldBiTangent;
  vsOutput.uv = vsInput.uv;
  return vsOutput;
}

const TRANSPARENT_OPAQUE: u32 = 0u;
const TRANSPARENT_MASK: u32 = 1u;
const TRANSPARENT_BLEND: u32 = 2u;
const PI: f32 = 3.14159265;

struct Material{
  baseFactor: vec4f,
  emissiveFactor: vec3f,
  reflectance: f32,
  roughnessFactor: f32,
  metallicFactor: f32,
  normalScale: f32,
  aoStrength: f32,
  transparentMode: u32,
  alphaCutoff: f32,
};

@group(0) @binding(2) var<uniform> light: Light;
@group(0) @binding(3) var directShadowMap: texture_depth_2d_array;
@group(0) @binding(4) var directSampler: sampler_comparison;
@group(0) @binding(5) var spotShadowMap: texture_depth_2d_array;
@group(0) @binding(6) var spotSampler: sampler_comparison;
// @group(0) @binding(7) var irradianceMap: texture_cube<f32>;
// @group(0) @binding(8) var irradianceSampler: sampler;
// @group(0) @binding(9) var prefilterMap: texture_cube<f32>;
// @group(0) @binding(10) var prefilterSampler: sampler;
// @group(0) @binding(11) var brdfLUT: texture_2d<f32>;
// @group(0) @binding(12) var brdfLUTSampler: sampler;

@group(1) @binding(0) var<uniform> material: Material;
@group(1) @binding(1) var baseMap: texture_2d<f32>;
@group(1) @binding(2) var baseSampler: sampler;
@group(1) @binding(3) var metallicRoughnessMap: texture_2d<f32>;
@group(1) @binding(4) var metallicRoughnessSampler: sampler;
@group(1) @binding(5) var normalMap: texture_2d<f32>;
@group(1) @binding(6) var normalSampler: sampler;
@group(1) @binding(7) var emissiveMap: texture_2d<f32>;
@group(1) @binding(8) var emissiveSampler: sampler;
@group(1) @binding(9) var aoMap: texture_2d<f32>;
@group(1) @binding(10) var aoSampler: sampler;

@fragment
fn fsMain(vsOutput: VSOutput) -> @location(0) vec4f {
  var N = normalize(vsOutput.worldNormal);
  var TBN = mat3x3f(normalize(vsOutput.worldTangent), normalize(vsOutput.worldBiTangent), N);
  var Nmap = getNormalMap(vsOutput.uv, TBN);
  var V = normalize(camera.position - vsOutput.worldPosition);
  var baseColor = textureSample(baseMap, baseSampler, vsOutput.uv) * material.baseFactor;
  var roughnessAndMetalness = getRoughnessAndMetalness(vsOutput.uv);
  var roughness = roughnessAndMetalness.x;
  var metallic = roughnessAndMetalness.y;

  // alpha
  var alpha = baseColor.a;
  if(material.transparentMode == TRANSPARENT_OPAQUE){
    alpha = 1.0;
  }
  else if(material.transparentMode == TRANSPARENT_MASK){
    if(alpha < material.alphaCutoff){
      discard;
    }
    alpha = 1.0;
  }

  //
  var diffuseColor = (1.0 - metallic) * baseColor.rgb;
  var F0 = 0.16 * material.reflectance * material.reflectance * (1.0 - metallic) + baseColor.rgb * metallic;
  
  // light reflection
  var totalReflection = vec3f(0.0);
  totalReflection += directLightCalc(diffuseColor, F0, roughness, Nmap, V, N, vsOutput.worldPosition);

  // ambient
  // totalReflection += ambient(diffuseColor, F0, roughness, N, V) * getAo();

  // emissive
  totalReflection += getEmissive(vsOutput.uv);

  // postprocess
  totalReflection = postprocess(totalReflection);

  return vec4f(totalReflection, alpha);
}
fn postprocess(color: vec3f) -> vec3f{
  // reinhard tone mapping
  var output = color / (color + vec3f(1.0));

  // gamma correction
  var gamma = 2.2;
  output = pow(output, vec3f(1.0/gamma));

  return output;
}
fn getNormalMap(uv: vec2f, TBN: mat3x3f) -> vec3f{
  var normal = textureSample(normalMap, normalSampler, uv).rgb;
  normal = normal * 2.0 - 1.0; // map 0 1 -> -1 1
  normal.xy = normal.xy * material.normalScale;
  normal.z = sqrt(max(1.0 - dot(normal.xy, normal.xy), 0.0));
  normal = normalize(TBN * normal);
  return normal;
}
fn getRoughnessAndMetalness(uv: vec2f) -> vec2f{
  // g roughness b metallic in gltf
  return textureSample(metallicRoughnessMap, metallicRoughnessSampler, uv).gb
    * vec2f(material.roughnessFactor, material.metallicFactor);
}
fn getEmissive(uv: vec2f) -> vec3f{
  return textureSample(emissiveMap, emissiveSampler, uv).rgb * material.emissiveFactor;
}
fn getAo(uv: vec2f) -> f32{
  var aoValue = textureSample(aoMap, aoSampler, uv).r;
  return mix(1.0, aoValue, material.aoStrength); // 1.0 receive full indirect/ambient lighting
}

fn DistributionGGX(N: vec3f, H: vec3f, roughness: f32) -> f32{
  var a = roughness*roughness;
  var a2 = a*a;
  var NdotH = max(dot(N, H), 0.0);
  var NdotH2 = NdotH*NdotH;

  var nom   = a2;
  var denom = (NdotH2 * (a2 - 1.0) + 1.0);
  denom = PI * denom * denom;

  return nom / denom;
}
fn GeometrySchlickGGX(NdotV: f32, roughness: f32) -> f32{
  var r = (roughness + 1.0);
  var k = (r*r) / 8.0;

  var nom   = NdotV;
  var denom = NdotV * (1.0 - k) + k;

  return nom / denom;
}
fn GeometrySmith(N: vec3f, V: vec3f, L: vec3f, roughness: f32) -> f32{
  var NdotV = max(dot(N, V), 0.0);
  var NdotL = max(dot(N, L), 0.0);
  var ggx2 = GeometrySchlickGGX(NdotV, roughness);
  var ggx1 = GeometrySchlickGGX(NdotL, roughness);

  return ggx1 * ggx2;
}
fn fresnelSchlick(cosTheta: f32, F0: vec3f) -> vec3f{
  return F0 + (1.0 - F0) * pow(clamp(1.0 - cosTheta, 0.0, 1.0), 5.0);
}
fn Fd_Lambert() -> f32{
  return 1.0 / PI;
}
fn BRDF(diffuseColor: vec3f, F0: vec3f, roughness: f32, N: vec3f, V: vec3f, L: vec3f) -> vec3f{
  var H = normalize(V + L);

  // Cook-Torrance BRDF
  var NDF = DistributionGGX(N, H, roughness);   
  var G   = GeometrySmith(N, V, L, roughness);      
  var F   = fresnelSchlick(clamp(dot(H, V), 0.0, 1.0), F0);

  var numerator = NDF * G * F;
  var denominator = 4.0 * max(dot(N, V), 0.0) * max(dot(N, L), 0.0) + 0.0001; // + 0.0001 to prevent divide by zero
  var Fr = numerator / denominator;
  var Fd = (1.0 - F) * diffuseColor * Fd_Lambert();

  var NoL = max(dot(N, L), 0.0);
  return (Fr + Fd) * NoL;
}

fn directLightCalc(
  diffuseColor: vec3f, F0: vec3f, roughness: f32,
  Nmap: vec3f, V: vec3f, N: vec3f, fragWorldPosition: vec3f,
) -> vec3f{
  if(light.directLight.hasLight == 0u){
    return vec3f(0.0);
  }
  var L = normalize(-light.directLight.dir);
  var Li = light.directLight.color * light.directLight.intensity;
  var lightReflection = BRDF(diffuseColor, F0, roughness, Nmap, V, L) * Li;

  var NoL = max(dot(N, L), 0.0);
  var shadow = directShadowTest(fragWorldPosition, NoL, N);
  return lightReflection * shadow;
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
