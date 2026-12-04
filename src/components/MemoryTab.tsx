import React, { useState } from 'react';
import { MemoryEntry } from '../types';
import { Brain, Plus, Trash2, Edit3, Save, X, Search, Check, Download } from 'lucide-react';
import confetti from 'canvas-confetti';

interface MemoryTabProps {
  memories: MemoryEntry[];
  onAddMemory: (entry: Omit<MemoryEntry, 'id' | 'updatedAt'>) => void;
  onUpdateMemory: (id: string, entry: Partial<MemoryEntry>) => void;
  onDeleteMemory: (id: string) => void;
  onClearAll: () => void;
}

const CATEGORY_LABELS: Record<string, string> = {
  perfil: 'Perfil do Utilizador',
  preferencias: 'Preferências de Resposta',
  projetos: 'Projetos e Contexto',
  regras: 'Regras e Diretrizes',
  geral: 'Geral',
};

export const MemoryTab: React.FC<MemoryTabProps> = ({
  memories,
  onAddMemory,
  onUpdateMemory,
  onDeleteMemory,
  onClearAll,
}) => {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [isAdding, setIsAdding] = useState(false);
  const [newKey, setNewKey] = useState('');
  const [newValue, setNewValue] = useState('');
  const [newCat, setNewCat] = useState<MemoryEntry['category']>('preferencias');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editKey, setEditKey] = useState('');
  const [editValue, setEditValue] = useState('');
  const [editCat, setEditCat] = useState<MemoryEntry['category']>('preferencias');
  const [confirmingClear, setConfirmingClear] = useState(false);

  const filtered = memories.filter((m) => {
    const matchesSearch =
      m.key.toLowerCase().includes(search.toLowerCase()) ||
      m.value.toLowerCase().includes(search.toLowerCase());
    const matchesCat = selectedCategory === 'all' || m.category === selectedCategory;
    return matchesSearch && matchesCat;
  });

  const handleStartAdd = () => {
    setIsAdding(true);
    setNewKey('');
    setNewValue('');
    setNewCat('preferencias');
  };

  const handleSaveNew = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKey.trim() || !newValue.trim()) return;
    onAddMemory({
      key: newKey.trim(),
      value: newValue.trim(),
      category: newCat,
    });
    setIsAdding(false);
    confetti({ particleCount: 30, spread: 60, origin: { y: 0.8 } });
  };

  const handleStartEdit = (m: MemoryEntry) => {
    setEditingId(m.id);
    setEditKey(m.key);
    setEditValue(m.value);
    setEditCat(m.category);
  };

  const handleSaveEdit = (id: string) => {
    if (!editKey.trim() || !editValue.trim()) return;
    onUpdateMemory(id, {
      key: editKey.trim(),
      value: editValue.trim(),
      category: editCat,
    });
    setEditingId(null);
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(memories, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `luci-memorias-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 w-full space-y-6">
      {/* Top Banner */}
      <div className="bg-[#14171c] border border-[#262b33] rounded-2xl p-6 shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-[#B4FF39]/5 rounded-full blur-3xl pointer-events-none" />
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-[#B4FF39]/10 border border-[#B4FF39]/20 flex items-center justify-center text-[#B4FF39]">
              <Brain className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-[#E8ECEF]">
                Memória da Luci
              </h1>
              <p className="text-xs text-[#8A939E] mt-0.5">
                Factos, preferências e regras que a Luci recorda permanentemente em todas as sessões.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleExport}
              disabled={memories.length === 0}
              className="px-3 py-2 rounded-xl bg-[#1b1f26] border border-[#262b33] text-xs font-mono text-[#8A939E] hover:text-[#E8ECEF] hover:border-[#8A939E] transition-colors flex items-center gap-1.5 disabled:opacity-40"
              title="Exportar memórias em JSON"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar
            </button>
            <button
              onClick={handleStartAdd}
              className="px-4 py-2 rounded-xl bg-[#B4FF39] text-[#0D0F12] font-semibold text-xs tracking-wide flex items-center gap-1.5 hover:bg-[#c4ff5a] transition-all shadow-lg shadow-[#B4FF39]/10 active:scale-95"
            >
              <Plus className="w-4 h-4" />
              Adicionar Memória
            </button>
          </div>
        </div>

        {/* Stats Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6 pt-5 border-t border-[#262b33]">
          <div>
            <span className="text-[11px] font-mono text-[#8A939E] uppercase tracking-wider block">Total de Factos</span>
            <span className="text-lg font-bold font-mono text-[#E8ECEF]">{memories.length}</span>
          </div>
          <div>
            <span className="text-[11px] font-mono text-[#8A939E] uppercase tracking-wider block">Perfil</span>
            <span className="text-lg font-bold font-mono text-[#B4FF39]">
              {memories.filter((m) => m.category === 'perfil').length}
            </span>
          </div>
          <div>
            <span className="text-[11px] font-mono text-[#8A939E] uppercase tracking-wider block">Preferências</span>
            <span className="text-lg font-bold font-mono text-[#5cc8ff]">
              {memories.filter((m) => m.category === 'preferencias').length}
            </span>
          </div>
          <div>
            <span className="text-[11px] font-mono text-[#8A939E] uppercase tracking-wider block">Projetos</span>
            <span className="text-lg font-bold font-mono text-[#ffb86c]">
              {memories.filter((m) => m.category === 'projetos').length}
            </span>
          </div>
        </div>

        {/* Quick Add Presets */}
        <div className="mt-4 pt-3 border-t border-[#262b33] flex flex-wrap gap-2 items-center">
          <span className="text-[10px] font-mono text-[#8A939E] uppercase tracking-wider">Sugestões de memória:</span>
          {[
            { key: 'cargo', val: 'Desenvolvedor Full-Stack', cat: 'perfil' },
            { key: 'estilo', val: 'Respostas diretas e precisas sem enrolação', cat: 'preferencias' },
            { key: 'localizacao', val: 'Maputo, Moçambique', cat: 'perfil' },
            { key: 'tecnologias', val: 'TypeScript, React, Node.js e Tailwind CSS', cat: 'projetos' },
          ].map((preset, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                onAddMemory({ key: preset.key, value: preset.val, category: preset.cat as any });
                confetti({ particleCount: 25, spread: 50, origin: { y: 0.8 } });
              }}
              className="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-[#0D0F12] border border-[#262b33] hover:border-[#B4FF39] text-[#E8ECEF] hover:text-[#B4FF39] transition-colors flex items-center gap-1 active:scale-95"
            >
              + {preset.val}
            </button>
          ))}
        </div>
      </div>

      {/* Add Memory Modal/Inline Form */}
      {isAdding && (
        <form
          onSubmit={handleSaveNew}
          className="bg-[#14171c] border border-[#B4FF39]/40 rounded-2xl p-5 space-y-4 animate-rise shadow-2xl"
        >
          <div className="flex items-center justify-between pb-2 border-b border-[#262b33]">
            <h3 className="text-sm font-semibold text-[#E8ECEF] flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#B4FF39]" />
              Nova Lembrança Permanente
            </h3>
            <button
              type="button"
              onClick={() => setIsAdding(false)}
              className="text-[#8A939E] hover:text-[#E8ECEF]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-[11px] font-mono text-[#8A939E] uppercase block mb-1">
                Identificador / Tópico
              </label>
              <input
                type="text"
                value={newKey}
                onChange={(e) => setNewKey(e.target.value)}
                placeholder="Ex: linguagem_favorita"
                className="w-full bg-[#0D0F12] border border-[#262b33] rounded-lg px-3 py-2 text-xs font-mono text-[#E8ECEF] focus:outline-none focus:border-[#B4FF39]"
                required
                autoFocus
              />
            </div>
            <div>
              <label className="text-[11px] font-mono text-[#8A939E] uppercase block mb-1">
                Categoria
              </label>
              <select
                value={newCat}
                onChange={(e) => setNewCat(e.target.value as any)}
                className="w-full bg-[#0D0F12] border border-[#262b33] rounded-lg px-3 py-2 text-xs font-mono text-[#E8ECEF] focus:outline-none focus:border-[#B4FF39]"
              >
                <option value="perfil">Perfil do Utilizador</option>
                <option value="preferencias">Preferências de Resposta</option>
                <option value="projetos">Projetos & Contexto</option>
                <option value="regras">Regras & Diretrizes</option>
                <option value="geral">Geral</option>
              </select>
            </div>
            <div className="sm:col-span-3">
              <label className="text-[11px] font-mono text-[#8A939E] uppercase block mb-1">
                O que a Luci deve recordar?
              </label>
              <textarea
                value={newValue}
                onChange={(e) => setNewValue(e.target.value)}
                placeholder="Ex: Sempre responder em português de Portugal com código limpo e tipado em TypeScript."
                rows={2}
                className="w-full bg-[#0D0F12] border border-[#262b33] rounded-lg px-3 py-2 text-xs font-mono text-[#E8ECEF] focus:outline-none focus:border-[#B4FF39] resize-none"
                required
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsAdding(false)}
              className="px-3 py-1.5 rounded-lg border border-[#262b33] text-xs text-[#8A939E] hover:text-[#E8ECEF]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-[#B4FF39] text-[#0D0F12] font-semibold text-xs hover:bg-[#c4ff5a] flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" />
              Guardar na Memória
            </button>
          </div>
        </form>
      )}

      {/* Search and Category Filters */}
      <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-[#8A939E] absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Pesquisar memórias..."
            className="w-full bg-[#14171c] border border-[#262b33] rounded-xl pl-9 pr-3 py-2 text-xs font-mono text-[#E8ECEF] placeholder-[#8A939E] focus:outline-none focus:border-[#B4FF39]"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
          {['all', 'perfil', 'preferencias', 'projetos', 'regras', 'geral'].map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1 rounded-lg text-xs font-mono whitespace-nowrap shrink-0 transition-colors ${
                selectedCategory === cat
                  ? 'bg-[#B4FF39] text-[#0D0F12] font-semibold'
                  : 'bg-[#14171c] border border-[#262b33] text-[#8A939E] hover:text-[#E8ECEF]'
              }`}
            >
              {cat === 'all' ? 'Todas' : CATEGORY_LABELS[cat] || cat}
            </button>
          ))}
        </div>
      </div>

      {/* Memories List */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="bg-[#14171c]/50 border border-[#262b33] rounded-2xl p-8 text-center">
            <Brain className="w-8 h-8 text-[#8A939E] mx-auto mb-3 opacity-50" />
            <p className="text-sm font-semibold text-[#E8ECEF]">Nenhuma memória encontrada</p>
            <p className="text-xs text-[#8A939E] mt-1 max-w-sm mx-auto">
              A Luci aprende automaticamente os teus hábitos e preferências no chat, ou podes registar manualmente acima.
            </p>
          </div>
        ) : (
          filtered.map((m) => {
            const isEditing = editingId === m.id;
            return (
              <div
                key={m.id}
                className="bg-[#14171c] border border-[#262b33] rounded-xl p-4 hover:border-[#38404c] transition-colors group relative"
              >
                {isEditing ? (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={editKey}
                        onChange={(e) => setEditKey(e.target.value)}
                        className="bg-[#0D0F12] border border-[#262b33] rounded-lg px-3 py-1.5 text-xs font-mono text-[#E8ECEF]"
                      />
                      <select
                        value={editCat}
                        onChange={(e) => setEditCat(e.target.value as any)}
                        className="bg-[#0D0F12] border border-[#262b33] rounded-lg px-3 py-1.5 text-xs font-mono text-[#E8ECEF]"
                      >
                        <option value="perfil">Perfil</option>
                        <option value="preferencias">Preferências</option>
                        <option value="projetos">Projetos</option>
                        <option value="regras">Regras</option>
                        <option value="geral">Geral</option>
                      </select>
                    </div>
                    <textarea
                      value={editValue}
                      onChange={(e) => setEditValue(e.target.value)}
                      rows={2}
                      className="w-full bg-[#0D0F12] border border-[#262b33] rounded-lg px-3 py-1.5 text-xs font-mono text-[#E8ECEF] resize-none"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        onClick={() => setEditingId(null)}
                        className="px-2.5 py-1 text-xs border border-[#262b33] rounded text-[#8A939E]"
                      >
                        Cancelar
                      </button>
                      <button
                        onClick={() => handleSaveEdit(m.id)}
                        className="px-3 py-1 text-xs bg-[#B4FF39] text-[#0D0F12] font-semibold rounded flex items-center gap-1"
                      >
                        <Save className="w-3.5 h-3.5" />
                        Salvar
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1.5 flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-semibold text-[#B4FF39]">
                          {m.key}
                        </span>
                        <span className="text-[11px] font-mono text-[#8A939E]">
                          · {CATEGORY_LABELS[m.category] || m.category} · {new Date(m.updatedAt).toLocaleDateString('pt-PT')}
                        </span>
                      </div>
                      <p className="text-xs text-[#E8ECEF] font-mono leading-relaxed break-words">
                        {m.value}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 opacity-80 sm:opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        onClick={() => handleStartEdit(m)}
                        className="p-1.5 text-[#8A939E] hover:text-[#E8ECEF] rounded hover:bg-[#1b1f26]"
                        title="Editar memória"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => onDeleteMemory(m.id)}
                        className="p-1.5 text-[#8A939E] hover:text-[#ff7a6b] rounded hover:bg-[#1b1f26]"
                        title="Esquecer este facto"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {memories.length > 0 && (
        <div className="flex justify-between items-center pt-4 border-t border-[#262b33]">
          <span className="text-[11px] font-mono text-[#8A939E]">
            A Luci utiliza estas memórias para personalizar as respostas de forma contínua.
          </span>
          {confirmingClear ? (
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono text-[#ff7a6b]">Confirmar limpeza?</span>
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  setConfirmingClear(false);
                }}
                className="px-2.5 py-1 rounded-lg bg-[#ff7a6b] text-[#0D0F12] text-xs font-mono font-semibold"
              >
                Sim, limpar
              </button>
              <button
                type="button"
                onClick={() => setConfirmingClear(false)}
                className="px-2.5 py-1 rounded-lg border border-[#262b33] text-xs font-mono text-[#8A939E] hover:text-[#E8ECEF]"
              >
                Cancelar
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmingClear(true)}
              className="text-xs font-mono text-[#8A939E] hover:text-[#ff7a6b] transition-colors"
            >
              Limpar todas as memórias
            </button>
          )}
        </div>
      )}
    </div>
  );
};
