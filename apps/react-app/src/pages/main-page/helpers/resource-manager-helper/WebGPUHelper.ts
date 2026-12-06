export class WebGPUHelper{
  private static _instance: WebGPUHelper;
  static getInstance(){
    if(!this._instance) this._instance = new WebGPUHelper();
    return this._instance;
  }
  private _device?: GPUDevice;
  get device(){
    if(!this._device) throw "device not inited";
    return this._device;
  }
  private constructor(){}
  public async init(){
    // get device
    const adapter = await navigator.gpu.requestAdapter();
    const device = await adapter?.requestDevice({
      requiredFeatures: ["texture-compression-bc"]
    });
    if(!device) throw "browser dont support webgpu";
    this._device = device;
  }
  public static uniformAlign(){
    const device = WebGPUHelper.getInstance().device;
    return device.limits.minUniformBufferOffsetAlignment;
  }
  public static createBuffer(view: ArrayBufferView, usage: GPUBufferUsageFlags, label?: string){
    const rawData = new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
    const device = WebGPUHelper.getInstance().device;
    const buffer = device.createBuffer({
      label,
      size: (rawData.byteLength + 3) & ~3, // multiples of 4
      usage,
      mappedAtCreation: true,
    });
    const mappedData = new Uint8Array(buffer.getMappedRange());
    mappedData.set(rawData);
    buffer.unmap();
    return buffer;
  }
  public static createBufferWithSize(sizeInByte: number, usage: GPUBufferUsageFlags, label?: string){
    const device = WebGPUHelper.getInstance().device;
    const buffer = device.createBuffer({
      label,
      size: (sizeInByte + 3) & ~3, // multiples of 4
      usage,
    });
    return buffer;
  }
}
