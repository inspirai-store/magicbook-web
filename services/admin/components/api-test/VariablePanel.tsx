/**
 * 变量面板组件
 * 显示当前所有会话变量，支持添加/编辑/删除
 */

import { useState } from 'react';
import { Plus, Trash2, Edit2, Copy, Check, Clock, Zap, Variable } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { SessionVariable, getBuiltInVariableNames, getVariableNameError } from '../../src/api-test';
import { useConfirm } from '../../src/components/ConfirmDialog';

interface VariablePanelProps {
  variables: SessionVariable[];
  onAdd: (name: string, value: string) => void;
  onEdit: (name: string, value: string) => void;
  onDelete: (name: string) => void;
  onClear: () => void;
}

export function VariablePanel({
  variables,
  onAdd,
  onEdit,
  onDelete,
  onClear,
}: VariablePanelProps) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingVar, setEditingVar] = useState<string | null>(null);
  const [copiedVar, setCopiedVar] = useState<string | null>(null);
  const confirm = useConfirm();

  // 复制变量引用
  const copyVariable = async (name: string) => {
    await navigator.clipboard.writeText(`{{${name}}}`);
    setCopiedVar(name);
    setTimeout(() => setCopiedVar(null), 2000);
  };

  // 内置变量
  const builtInVars = getBuiltInVariableNames();

  return (
    <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
      {/* 标题栏 */}
      <div className="px-3 py-2 border-b border-slate-100 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Variable className="w-4 h-4 text-primary" />
          <h3 className="text-xs font-black text-slate-900">会话变量</h3>
          {variables.length > 0 && (
            <span className="px-1.5 py-0.5 bg-primary/10 text-primary text-[9px] rounded-full font-bold">
              {variables.length}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setShowAddForm(true)}
            className="p-1 text-slate-400 hover:text-primary transition-colors"
            title="添加变量"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          {variables.length > 0 && (
            <button
              onClick={async () => {
                const confirmed = await confirm({ message: '确定清空所有变量？' });
                if (confirmed) {
                  onClear();
                }
              }}
              className="p-1 text-slate-400 hover:text-rose-500 transition-colors"
              title="清空变量"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* 变量列表 */}
      <div className="max-h-[300px] overflow-y-auto">
        {/* 添加表单 */}
        <AnimatePresence>
          {showAddForm && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden"
            >
              <AddVariableForm
                onAdd={(name, value) => {
                  onAdd(name, value);
                  setShowAddForm(false);
                }}
                onCancel={() => setShowAddForm(false)}
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* 用户变量 */}
        {variables.length > 0 ? (
          <div className="p-2 space-y-1">
            {variables.map(variable => (
              <VariableItem
                key={variable.name}
                variable={variable}
                isEditing={editingVar === variable.name}
                isCopied={copiedVar === variable.name}
                onEdit={() => setEditingVar(variable.name)}
                onSave={(value) => {
                  onEdit(variable.name, value);
                  setEditingVar(null);
                }}
                onCancel={() => setEditingVar(null)}
                onDelete={() => onDelete(variable.name)}
                onCopy={() => copyVariable(variable.name)}
              />
            ))}
          </div>
        ) : (
          !showAddForm && (
            <div className="p-4 text-center">
              <Variable className="w-6 h-6 mx-auto mb-2 text-slate-300" />
              <p className="text-xs text-slate-400">暂无变量</p>
              <p className="text-[10px] text-slate-300 mt-1">执行请求后可提取响应值</p>
            </div>
          )
        )}

        {/* 内置变量提示 */}
        <div className="px-3 py-2 border-t border-slate-100 bg-slate-50/50">
          <div className="flex items-center gap-1.5 mb-1">
            <Zap className="w-3 h-3 text-amber-500" />
            <span className="text-[10px] font-bold text-slate-500">内置变量</span>
          </div>
          <div className="flex flex-wrap gap-1">
            {builtInVars.slice(0, 4).map(name => (
              <span
                key={name}
                className="px-1.5 py-0.5 bg-amber-50 text-amber-700 text-[9px] rounded font-mono cursor-pointer hover:bg-amber-100"
                onClick={() => navigator.clipboard.writeText(`{{${name}}}`)}
                title={`点击复制: {{${name}}}`}
              >
                {`{{${name}}}`}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// 添加变量表单
interface AddVariableFormProps {
  onAdd: (name: string, value: string) => void;
  onCancel: () => void;
}

function AddVariableForm({ onAdd, onCancel }: AddVariableFormProps) {
  const [name, setName] = useState('');
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const nameError = getVariableNameError(name);
    if (nameError) {
      setError(nameError);
      return;
    }

    onAdd(name, value);
  };

  return (
    <form onSubmit={handleSubmit} className="p-2 border-b border-slate-100 bg-primary/5">
      <div className="space-y-2">
        <input
          type="text"
          value={name}
          onChange={e => {
            setName(e.target.value);
            setError(null);
          }}
          placeholder="变量名"
          className="w-full px-2 py-1 text-xs border border-slate-200 rounded focus:outline-none focus:ring-1 focus:ring-primary/20"
          autoFocus
        />
        <input
          type="text"
          value={value}
          onChange={e => setValue(e.target.value)}
          placeholder="变量值"
          className="w-full px-2 py-1 text-xs border border-slate-200 rounded font-mono focus:outline-none focus:ring-1 focus:ring-primary/20"
        />
        {error && <p className="text-[10px] text-rose-500">{error}</p>}
        <div className="flex gap-1">
          <button
            type="submit"
            className="flex-1 px-2 py-1 bg-primary text-white text-xs rounded hover:bg-primary/90"
          >
            添加
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="px-2 py-1 text-slate-500 text-xs rounded hover:bg-slate-100"
          >
            取消
          </button>
        </div>
      </div>
    </form>
  );
}

// 变量项
interface VariableItemProps {
  variable: SessionVariable;
  isEditing: boolean;
  isCopied: boolean;
  onEdit: () => void;
  onSave: (value: string) => void;
  onCancel: () => void;
  onDelete: () => void;
  onCopy: () => void;
}

function VariableItem({
  variable,
  isEditing,
  isCopied,
  onEdit,
  onSave,
  onCancel,
  onDelete,
  onCopy,
}: VariableItemProps) {
  const [editValue, setEditValue] = useState(variable.value);

  // 来源图标
  const SourceIcon = variable.source === 'extracted' ? Clock : variable.source === 'builtin' ? Zap : Variable;
  const sourceColor = variable.source === 'extracted' ? 'text-emerald-500' : variable.source === 'builtin' ? 'text-amber-500' : 'text-slate-400';

  if (isEditing) {
    return (
      <div className="p-2 bg-primary/5 rounded-lg space-y-1">
        <div className="text-[10px] font-bold text-slate-600">{variable.name}</div>
        <input
          type="text"
          value={editValue}
          onChange={e => setEditValue(e.target.value)}
          className="w-full px-2 py-1 text-xs border border-slate-200 rounded font-mono focus:outline-none focus:ring-1 focus:ring-primary/20"
          autoFocus
        />
        <div className="flex gap-1">
          <button
            onClick={() => onSave(editValue)}
            className="flex-1 px-2 py-0.5 bg-primary text-white text-[10px] rounded hover:bg-primary/90"
          >
            保存
          </button>
          <button
            onClick={onCancel}
            className="px-2 py-0.5 text-slate-500 text-[10px] rounded hover:bg-slate-100"
          >
            取消
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="group flex items-start gap-2 p-2 rounded-lg hover:bg-slate-50 transition-colors">
      <SourceIcon className={`w-3.5 h-3.5 mt-0.5 flex-shrink-0 ${sourceColor}`} />

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1">
          <span className="text-xs font-bold text-slate-700">{variable.name}</span>
          {variable.extractedFrom && (
            <span className="text-[9px] text-slate-400 truncate" title={variable.extractedFrom}>
              ← {variable.extractedFrom.split('/').pop()}
            </span>
          )}
        </div>
        <div
          className="text-[10px] text-slate-500 font-mono truncate cursor-pointer"
          onClick={onCopy}
          title={variable.value}
        >
          {variable.value.slice(0, 50)}{variable.value.length > 50 ? '...' : ''}
        </div>
      </div>

      {/* 操作按钮 */}
      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
        <button
          onClick={onCopy}
          className="p-1 text-slate-400 hover:text-primary transition-colors"
          title="复制引用"
        >
          {isCopied ? (
            <Check className="w-3 h-3 text-emerald-500" />
          ) : (
            <Copy className="w-3 h-3" />
          )}
        </button>
        <button
          onClick={onEdit}
          className="p-1 text-slate-400 hover:text-primary transition-colors"
          title="编辑"
        >
          <Edit2 className="w-3 h-3" />
        </button>
        <button
          onClick={onDelete}
          className="p-1 text-slate-400 hover:text-rose-500 transition-colors"
          title="删除"
        >
          <Trash2 className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
}

export default VariablePanel;
