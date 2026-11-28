struct Camera{
  vp: mat4x4f,
  position: vec3f
};
struct Instance{
  model: mat4x4f
}
struct VSInput{
  @location(0) position: vec3f,
  @builtin(instance_index) instanceIdx: u32
};
struct VSOutput{
  @builtin(position) position: vec4f
};

@group(0) @binding(0) var<uniform> camera: Camera;
@group(0) @binding(1) var<storage, read> instances: array<Instance>;

@vertex
fn vsMain(vsInput: VSInput) -> VSOutput{
  var instance = instances[vsInput.instanceIdx];
  var vsOutput: VSOutput;
  vsOutput.position = camera.vp * instance.model * vec4f(vsInput.position, 1.0);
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

@group(1) @binding(0) var<uniform> material: Material;

@fragment
fn fsMain() -> @location(0) vec4f{
  var alpha = material.color.a;
  var color = material.color.rgb;
  if(material.transparentMode == TRANSPARENT_OPAQUE){
    alpha = 1.0;
  }
  else if(material.transparentMode == TRANSPARENT_MASK){
    if(alpha < material.alphaCutoff){
      discard;
    }
    alpha = 1.0;
  }

  return vec4f(color, alpha);
}
