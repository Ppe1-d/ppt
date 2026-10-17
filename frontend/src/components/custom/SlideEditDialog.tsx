import { useState } from 'react';
import type { Slide } from '@shared/types/api';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';

interface Props {
  slide: Slide;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (title: string, bullets: string[]) => void;
}

function EditForm({ slide, onSave, onCancel }: { slide: Slide; onSave: Props['onSave']; onCancel: () => void }) {
  const [title, setTitle] = useState(slide.title);
  const [text, setText] = useState(slide.bullets.join('\n'));
  return (
    <>
      <div className="space-y-3">
        <div className="space-y-1.5">
          <label htmlFor="slide-title" className="text-xs font-semibold">页面标题</label>
          <Input id="slide-title" value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="slide-bullets" className="text-xs font-semibold">要点（每行一条）</label>
          <Textarea id="slide-bullets" rows={8} value={text} onChange={(e) => setText(e.target.value)} />
        </div>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onCancel}>取消</Button>
        <Button
          onClick={() =>
            onSave(
              title.trim(),
              text
                .split('\n')
                .map((l) => l.trim())
                .filter(Boolean)
            )
          }
        >
          保存
        </Button>
      </DialogFooter>
    </>
  );
}

export default function SlideEditDialog({ slide, open, onOpenChange, onSave }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>编辑本页内容</DialogTitle>
          <DialogDescription>仅修改当前页文字，版式会根据内容量自动重新适配。</DialogDescription>
        </DialogHeader>
        {open && <EditForm key={slide.id} slide={slide} onSave={onSave} onCancel={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}
