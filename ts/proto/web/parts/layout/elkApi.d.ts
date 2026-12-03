// The part of elkjs's interface that the layout wrapper uses.
export interface ElkPoint {
  readonly x: number;
  readonly y: number;
}
export type ElkOptions = Readonly<Record<string, string>>;
export interface ElkPort {
  readonly id: string;
  readonly x?: number;
  readonly y?: number;
  readonly width?: number;
  readonly height?: number;
  readonly layoutOptions?: ElkOptions;
}
export interface ElkNode {
  readonly id: string;
  readonly x?: number;
  readonly y?: number;
  readonly width?: number;
  readonly height?: number;
  readonly layoutOptions?: ElkOptions;
  readonly ports?: readonly ElkPort[];
  readonly children?: readonly ElkNode[];
  readonly edges?: readonly ElkEdge[];
}
export interface ElkLabel {
  readonly id?: string;
  readonly text?: string;
  readonly x?: number;
  readonly y?: number;
  readonly width?: number;
  readonly height?: number;
}
export interface ElkEdge {
  readonly id: string;
  readonly sources: readonly string[];
  readonly targets: readonly string[];
  readonly labels?: readonly ElkLabel[];
  // The node whose coordinates the sections are given in, where elkjs moved the edge there.
  readonly container?: string;
  readonly sections?: readonly {
    readonly startPoint: ElkPoint;
    readonly endPoint: ElkPoint;
    readonly bendPoints?: readonly ElkPoint[];
  }[];
}
export default class Elk {
  constructor(options: { readonly workerUrl: string });
  layout(graph: ElkNode): Promise<ElkNode>;
}
