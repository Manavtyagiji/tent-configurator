import type { PdfPreview } from '../services/pdf/productionPdf';

export interface CaptureView {
  label: string;
  azimuth: number;
  elevation: number;
}

/** Imperative handle the 3D viewer registers so non-3D code (PDF, cart) can grab renders. */
export interface ViewerHandle {
  capture(views: CaptureView[], width?: number): Promise<PdfPreview[]>;
}

export const viewerApi: { current: ViewerHandle | null } = { current: null };

export const DEFAULT_CAPTURE_VIEWS: CaptureView[] = [
  { label: 'Perspective', azimuth: 35, elevation: 18 },
  { label: 'Front', azimuth: 0, elevation: 6 },
  { label: 'Right', azimuth: 90, elevation: 6 },
  { label: 'Back', azimuth: 180, elevation: 6 },
  { label: 'Top', azimuth: 45, elevation: 70 },
];
