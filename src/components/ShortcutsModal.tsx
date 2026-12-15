import React from 'react';
import { Keyboard, X } from 'lucide-react';

interface ShortcutsModalProps {
  onClose: () => void;
}

const SHORTCUTS: Array<{ keys: string; desc: string }> = [
  { keys: 'Space', desc: '재생 / 일시정지' },
  { keys: '← / →', desc: '정확히 1프레임 뒤로 / 앞으로 이동' },
  { keys: 'Shift + ← / →', desc: '10프레임 뒤로 / 앞으로 이동' },
  { keys: 'Home / End', desc: '영상 처음 / 끝으로 이동' },
  { keys: 'S', desc: '현재 프레임 원본 화질 즉시 저장' },
  { keys: 'Ctrl + C', desc: '현재 프레임 이미지 클립보드 복사' },
  { keys: 'M', desc: '현재 프레임 북마크 추가 / 해제' },
  { keys: 'F', desc: '주변 7프레임 비교 바 열기 / 닫기' },
  { keys: 'I / O', desc: '선택 구간 시작점(In) / 종료점(Out) 지정' },
  { keys: 'L', desc: '선택 구간 반복 재생(Loop) 토글' },
  { keys: '타임라인 휠', desc: '1프레임 단위 미세 이동 (Shift: 10프레임)' },
  { keys: 'Ctrl + 휠', desc: '타임라인 확대 / 축소' },
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ onClose }) => {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-[#141821] border border-white/12 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-white/8 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Keyboard className="w-4 h-4 text-sky-400" />
            FrameCut 키보드 단축키
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 grid grid-cols-1 gap-1.5 max-h-[70vh] overflow-y-auto">
          {SHORTCUTS.map((item) => (
            <div
              key={item.keys}
              className="flex items-center justify-between px-3 py-2 rounded-lg bg-white/3 border border-white/5"
            >
              <span className="text-xs text-slate-300">{item.desc}</span>
              <kbd className="px-2 py-0.5 rounded-md bg-[#0b0d12] border border-white/15 text-[11px] font-semibold text-sky-300">
                {item.keys}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
