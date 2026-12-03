// The part of elkjs's interface that the layout of boxes uses.
export interface ElkPoint {
  readonly x: number;
  readonly y: number;
}
interface Port {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly layoutOptions?: Readonly<Record<string, string>>;
}
export interface ElkNode {
  readonly id: string;
  readonly x?: number;
  readonly y?: number;
  readonly width?: number;
  readonly height?: number;
  readonly layoutOptions?: Readonly<Record<string, string>>;
  readonly ports?: readonly Port[];
  readonly children?: readonly ElkNode[];
  readonly edges?: readonly ElkEdge[];
}
export interface ElkEdge {
  readonly id: string;
  readonly sources: readonly string[];
  readonly targets: readonly string[];
  readonly sections?: readonly {
    readonly startPoint: ElkPoint;
    readonly endPoint: ElkPoint;
    readonly bendPoints?: readonly ElkPoint[];
  }[];
}
export default class Elk {
  layout(graph: ElkNode): Promise<ElkNode>;
}
