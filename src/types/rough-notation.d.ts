declare module 'rough-notation' {
  export type RoughAnnotationType =
    | 'underline'
    | 'box'
    | 'circle'
    | 'highlight'
    | 'strike-through'
    | 'crossed-off'
    | 'bracket';

  export type RoughPadding = number | [number, number] | [number, number, number, number];

  export interface RoughAnnotationConfig {
    type: RoughAnnotationType;
    animate?: boolean;
    animationDuration?: number;
    color?: string;
    strokeWidth?: number;
    padding?: RoughPadding;
    iterations?: number;
    multiline?: boolean;
    rtl?: boolean;
    brackets?: string | string[];
  }

  export interface RoughAnnotation {
    isShowing(): boolean;
    show(): void;
    hide(): void;
    remove(): void;
    animate: boolean;
    animationDuration: number;
    iterations: number;
    color: string;
    strokeWidth: number;
    padding: RoughPadding;
  }

  export interface RoughAnnotationGroup {
    show(): void;
    hide(): void;
  }

  export function annotate(element: HTMLElement, config: RoughAnnotationConfig): RoughAnnotation;
  export function annotationGroup(annotations: RoughAnnotation[]): RoughAnnotationGroup;
}
