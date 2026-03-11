import { useState, useCallback } from 'react';
import ReactFlow, {
  Controls,
  Background,
  applyNodeChanges,
  applyEdgeChanges,
  addEdge,
  Node,
  Edge,
  OnNodesChange,
  OnEdgesChange,
  OnConnect,
} from 'reactflow';
import 'reactflow/dist/style.css';

// Base styling for common dark-mode node appearance
const nodeStyle = {
  background: '#1e1e1e',
  color: 'white',
  border: '1px solid rgba(255, 255, 255, 0.1)',
  borderRadius: '8px',
  padding: '10px 15px',
  fontSize: '12px',
  minWidth: '150px'
};

const initialNodes: Node[] = [
  {
    id: '1',
    type: 'input',
    data: { label: 'Data Source: My Library' },
    position: { x: 250, y: 5 },
    style: { ...nodeStyle, background: '#1db954', color: 'black', fontWeight: 'bold' }
  },
  {
    id: '2',
    data: { label: 'Filter: Rating >= 4' },
    position: { x: 100, y: 100 },
    style: nodeStyle
  },
  {
    id: '3',
    data: { label: 'Filter: Artist = "Bad Bunny"' },
    position: { x: 400, y: 100 },
    style: nodeStyle
  },
  {
    id: '4',
    type: 'output',
    data: { label: 'Output: 25 Tracks' },
    position: { x: 250, y: 200 },
    style: { ...nodeStyle, background: '#8b5cf6', fontWeight: 'bold' }
  },
];

const initialEdges: Edge[] = [
  { id: 'e1-2', source: '1', target: '2', animated: true, style: { stroke: '#1db954' } },
  { id: 'e1-3', source: '1', target: '3', animated: true, style: { stroke: '#1db954' } },
  { id: 'e2-4', source: '2', target: '4', animated: true, style: { stroke: '#8b5cf6' } },
  { id: 'e3-4', source: '3', target: '4', animated: true, style: { stroke: '#8b5cf6' } },
];

export default function NodeBuilder() {
  const [nodes, setNodes] = useState<Node[]>(initialNodes);
  const [edges, setEdges] = useState<Edge[]>(initialEdges);
  const [generatedSql, setGeneratedSql] = useState(
    "SELECT uri FROM tracks \nJOIN reviews ON tracks.id = reviews.track_id \nWHERE artist = 'Bad Bunny' OR rating >= 4\nLIMIT 25"
  );

  const onNodesChange: OnNodesChange = useCallback(
    (changes) => setNodes((nds) => applyNodeChanges(changes, nds)),
    []
  );
  const onEdgesChange: OnEdgesChange = useCallback(
    (changes) => setEdges((eds) => applyEdgeChanges(changes, eds)),
    []
  );
  const onConnect: OnConnect = useCallback(
    (params) => setEdges((eds) => addEdge(params, eds)),
    []
  );

  return (
    <div className="flex-1 flex flex-col h-full bg-[#1e1e1e] rounded-2xl border border-white/5 overflow-hidden">
      
      {/* Visual Canvas Area */}
      <div className="flex-1 border-b border-white/5 bg-black/50">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          fitView
          proOptions={{ hideAttribution: true }}
        >
          <Background color="#333" gap={16} />
          <Controls className="bg-[#1e1e1e] border-white/10 fill-white" />
        </ReactFlow>
      </div>

      {/* Code Generation Area */}
      <div className="h-48 p-6 font-mono text-sm flex flex-col bg-[#1e1e1e]">
        <div className="flex justify-between items-center mb-2">
          <span className="text-xs uppercase tracking-widest text-gray-500 font-sans font-bold">Generated SQL</span>
          <button className="btn-primary py-1 px-4 text-xs font-sans">Run Query & Create Playlist</button>
        </div>
        <textarea 
          className="flex-1 bg-black/30 border border-white/5 rounded-xl p-4 outline-none resize-none text-gray-300 w-full"
          value={generatedSql}
          readOnly
        />
      </div>

    </div>
  );
}
