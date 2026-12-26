// Both supported hosts provide structured cloning. Keep the simulation
// independent of DOM and Node types and expose only the operation it uses.
declare function structuredClone<T>(value: T): T;
