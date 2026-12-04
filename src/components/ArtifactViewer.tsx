import React, { useState } from 'react';
import { ArtifactItem } from '../types';
import { Code, Copy, Check, Download, X, FileText } from 'lucide-react';
import { exportWordDocument } from '../utils/exportUtils';
import { sanitizeHtml } from '../utils/sanitize';

interface ArtifactViewerProps {
  artifact: ArtifactItem | null;
  onClose: () => void;
}

export const ArtifactViewer: React.FC<ArtifactViewerProps> = ({ artifact, onClose }) => {
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<'code' | 'preview'>('code');

  if (!artifact) return null;

  const handleCopy = () => {
    navigator.clipboard.writeText(artifact.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const ext =
      artifact.language === 'typescript' || artifact.language === 'ts'
        ? 'ts'
        : artifact.language === 'javascript' || artifact.language === 'js'
        ? 'js'
        : artifact.language === 'html'
        ? 'html'
        : artifact.language === 'json'
        ? 'json'
        : artifact.language === 'css'
        ? 'css'
        : artifact.language === 'markdown' || artifact.language === 'md'
        ? 'md'
        : 'txt';

    const blob = new Blob([artifact.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${artifact.title.toLowerCase().replace(/[^a-z0-9]/g, '-')}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const isHtml = artifact.language === 'html' || artifact.type === 'markdown';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-rise">
      <div className="bg-[#14171c] border border-[#262b33] w-full max-w-4xl h-[85vh] rounded-2xl flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#262b33] flex items-center justify-between bg-[#0D0F12]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#B4FF39]/10 text-[#B4FF39] flex items-center justify-center">
              {artifact.type === 'code' ? <Code className="w-4 h-4" /> : <FileText className="w-4 h-4" />}
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#E8ECEF]">{artifact.title}</h2>
              <span className="text-[10px] font-mono text-[#8A939E]">
                Artefato · {artifact.language || artifact.type}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isHtml && (
              <div className="bg-[#1b1f26] p-0.5 rounded-lg border border-[#262b33] flex">
                <button
                  onClick={() => setActiveTab('code')}
                  className={`px-2.5 py-1 text-xs font-mono rounded whitespace-nowrap shrink-0 ${
                    activeTab === 'code' ? 'bg-[#B4FF39] text-[#0D0F12] font-semibold' : 'text-[#8A939E]'
                  }`}
                >
                  Código
                </button>
                <button
                  onClick={() => setActiveTab('preview')}
                  className={`px-2.5 py-1 text-xs font-mono rounded whitespace-nowrap shrink-0 ${
                    activeTab === 'preview' ? 'bg-[#B4FF39] text-[#0D0F12] font-semibold' : 'text-[#8A939E]'
                  }`}
                >
                  Preview
                </button>
              </div>
            )}

            <button
              onClick={handleCopy}
              className="px-2.5 py-1.5 rounded-lg border border-[#262b33] text-xs font-mono text-[#8A939E] hover:text-[#E8ECEF] flex items-center gap-1.5 hover:border-[#8A939E] whitespace-nowrap shrink-0"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#B4FF39]" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copiado' : 'Copiar'}
            </button>

            <button
              onClick={() => exportWordDocument(artifact.content, artifact.title)}
              className="px-2.5 py-1.5 rounded-lg border border-[#262b33] text-xs font-mono text-[#8A939E] hover:text-[#E8ECEF] flex items-center gap-1.5 hover:border-[#8A939E] whitespace-nowrap shrink-0"
              title="Exportar para Word (.doc)"
            >
              <FileText className="w-3.5 h-3.5" />
              Word
            </button>

            <button
              onClick={handleDownload}
              className="px-2.5 py-1.5 rounded-lg border border-[#262b33] text-xs font-mono text-[#8A939E] hover:text-[#E8ECEF] flex items-center gap-1.5 hover:border-[#8A939E] whitespace-nowrap shrink-0"
              title="Descarregar ficheiro"
            >
              <Download className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-[#8A939E] hover:text-[#E8ECEF] hover:bg-[#1b1f26]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-auto p-4 bg-[#0D0F12]">
          {activeTab === 'preview' && isHtml ? (
            <div className="h-full bg-white rounded-xl overflow-hidden shadow-inner">
              <iframe
                title={artifact.title}
                srcDoc={sanitizeHtml(artifact.content)}
                className="w-full h-full border-0"
                sandbox=""
              />
            </div>
          ) : (
            <pre className="text-xs font-mono text-[#E8ECEF] p-4 bg-[#14171c] rounded-xl border border-[#262b33] overflow-x-auto leading-relaxed selection:bg-[#B4FF39] selection:text-[#0D0F12]">
              <code>{artifact.content}</code>
            </pre>
          )}
        </div>
      </div>
    </div>
  );
};
