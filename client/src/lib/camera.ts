export class CameraManager {
  private stream: MediaStream | null = null;
  private videoElement: HTMLVideoElement | null = null;

  async initialize(videoElement: HTMLVideoElement): Promise<boolean> {
    this.videoElement = videoElement;
    
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'environment', // Use back camera
          width: { ideal: 1920 },
          height: { ideal: 1080 }
        }
      });

      videoElement.srcObject = this.stream;
      return true;
    } catch (error) {
      console.error('Failed to initialize camera:', error);
      return false;
    }
  }

  async capturePhoto(): Promise<string | null> {
    if (!this.videoElement) return null;

    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    
    if (!context) return null;

    // Optimize canvas size for OCR while keeping reasonable quality
    const maxWidth = 1200;
    const maxHeight = 1200;
    const videoWidth = this.videoElement.videoWidth;
    const videoHeight = this.videoElement.videoHeight;
    
    let { width, height } = this.calculateOptimalSize(videoWidth, videoHeight, maxWidth, maxHeight);
    
    canvas.width = width;
    canvas.height = height;
    
    context.drawImage(this.videoElement, 0, 0, width, height);
    
    // Use higher compression to reduce payload size
    return canvas.toDataURL('image/jpeg', 0.6);
  }

  private calculateOptimalSize(sourceWidth: number, sourceHeight: number, maxWidth: number, maxHeight: number) {
    const ratio = Math.min(maxWidth / sourceWidth, maxHeight / sourceHeight);
    return {
      width: Math.round(sourceWidth * ratio),
      height: Math.round(sourceHeight * ratio)
    };
  }

  async toggleFlash(): Promise<boolean> {
    if (!this.stream) return false;

    try {
      const track = this.stream.getVideoTracks()[0];
      const capabilities = track.getCapabilities() as any;
      
      if (!capabilities.torch) return false;

      const constraints = track.getConstraints() as any;
      const currentTorch = constraints.torch || false;
      
      await track.applyConstraints({
        advanced: [{ torch: !currentTorch } as any]
      });
      
      return !currentTorch;
    } catch (error) {
      console.error('Failed to toggle flash:', error);
      return false;
    }
  }

  stop(): void {
    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
      this.stream = null;
    }
  }

  static async isAvailable(): Promise<boolean> {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      return devices.some(device => device.kind === 'videoinput');
    } catch {
      return false;
    }
  }
}
