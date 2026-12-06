import { useLayoutEffect, useRef, useState } from 'react';
import { Box, Button, ButtonBase, Typography } from '@mui/material';
import { CodeBlock } from '../../../shared/components/CodeBlock';
import { PresentationIcon } from '../../../shared/components/PresentationIcon';
import type { LessonBlock, LessonMaterialView, RelationalMaterial } from '../types/learningTypes';
import { radius, roles } from '../../../app/theme/theme';
import { FileDownloadButton } from '../../../shared/components/FileUploadField';
import type { BinaryDownload } from '../../../shared/api/httpClient';
import { MarkdownRenderer } from '../../../shared/components/MarkdownRenderer';
/** Isolated preview blocks; production uses LiveLessonContent with decoded CT21 data. */
export function LessonContent({ blocks }: { blocks: LessonBlock[] }) {
    return <Box sx={{ '& p, & ul': { maxWidth: '70ch' }, '& p': { m: 0, mb: 2.5 } }}>
        {blocks.map((block, index) => {
            if (block.kind === 'heading') return <Typography key={index} component="h2" variant="h3" sx={{ mt: 5, mb: 2 }}>{block.text}</Typography>;
            if (block.kind === 'list') return <Box key={index} component="ul" sx={{ pl: 3, mb: 2.5, '& li': { mb: 1 } }}>{block.items.map((item) => <Typography key={item} component="li" variant="reading">{item}</Typography>)}</Box>;
            if (block.kind === 'code') return <CodeBlock key={index} code={block.code} language={block.language} caption={block.caption} />;
            if (block.kind === 'note') return <Box key={index} sx={{ bgcolor: roles.tone.sky.tint, borderRadius: `${radius.md}px`, p: 2, mb: 2.5, display: 'flex', gap: 1.5 }}>
                <PresentationIcon name="info" sx={{ color: roles.accent.linkOnTint, fontSize: 20, mt: .25 }} /><Typography variant="reading" component="p" sx={{ m: '0 !important' }}>{block.text}</Typography>
            </Box>;
            return <Typography key={index} component="p" variant="reading">{block.text}</Typography>;
        })}
    </Box>;
}

/** Preview-only material list. Production uses authenticated downloads and activated embeds below. */
export function MaterialList({ materials, onDownload }: { materials: LessonMaterialView[]; onDownload?: (id: string) => void }) {
    if (materials.length === 0) return <Typography variant="body2" sx={{ color: 'text.secondary' }}>No extra materials for this lesson.</Typography>;
    return <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 1 }}>
        {materials.map((material) => <Box component="li" key={material.id}>
            <ButtonBase component="a" href={material.kind === 'external_video' ? material.url : '#'} target={material.kind === 'external_video' ? '_blank' : undefined} rel="noreferrer noopener"
                onClick={(event) => { if (material.kind === 'file') { event.preventDefault(); onDownload?.(material.id); } }}
                sx={{ width: '100%', justifyContent: 'flex-start', gap: 1.5, p: 1.5, borderRadius: `${radius.md}px`, bgcolor: roles.bg.surface, textAlign: 'left', '&:hover': { bgcolor: roles.bg.rowHover } }}>
                <Box aria-hidden sx={{ width: 40, height: 40, borderRadius: `${radius.sm}px`, bgcolor: roles.bg.fill, display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                    <PresentationIcon name={material.kind === 'file' ? 'file' : 'video'} sx={{ fontSize: 20 }} />
                </Box>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography component="span" sx={{ display: 'block', fontWeight: 600, overflowWrap: 'anywhere' }}>{material.kind === 'file' ? material.name : material.title}</Typography>
                    <Typography component="span" variant="caption" sx={{ display: 'block', color: 'text.secondary' }}>{material.kind === 'file' ? material.description : 'External video · opens in a new tab'}</Typography>
                </Box>
                <PresentationIcon name={material.kind === 'file' ? 'download' : 'external'} sx={{ fontSize: 20, color: 'text.secondary' }} />
            </ButtonBase>
        </Box>)}
    </Box>;
}

export function videoTarget(value: string): {src:string;watch:string}|null {
    const match = /^https:\/\/www\.youtube-nocookie\.com\/embed\/([A-Za-z0-9_-]+)$/.exec(value);
    if (!match) return null;
    try { if (new URL(value).href !== value) return null; } catch { return null; }
    return {src:`https://www.youtube-nocookie.com/embed/${match[1]}`,watch:`https://www.youtube.com/watch?v=${match[1]}`};
}
export function ExternalVideo({title,url}:{title:string;url:string}) {
    const target=videoTarget(url), frame=useRef<HTMLDivElement>(null);
    const [size,setSize]=useState({width:0,height:0}),[activated,setActivated]=useState(false);
    useLayoutEffect(()=>{
        const el=frame.current; if(!el) return;
        const measure=()=>{ const rect=el.getBoundingClientRect(); setSize({width:rect.width,height:rect.height}); };
        measure(); const observer=new ResizeObserver(measure); observer.observe(el); return ()=>observer.disconnect();
    },[]);
    if(!target) return <Typography sx={{color:'text.secondary'}}>This video can't be shown.</Typography>;
    const supported=size.width>=200 && size.height>=200;
    return <Box component="figure" sx={{m:0}}>
        <Box ref={frame} sx={{aspectRatio:'16 / 9',bgcolor:roles.bg.fill,borderRadius:`${radius.lg}px`,overflow:'hidden',display:'grid',placeItems:'center'}}>
            {activated && supported ? <Box component="iframe" src={target.src} title={title} allow="encrypted-media; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" sx={{width:'100%',height:'100%',border:0}} />
                : <Box sx={{p:2,textAlign:'center'}}><PresentationIcon name="video" /><Typography sx={{mb:1}}>{title}</Typography>{supported && <Button variant="outlined" onClick={()=>setActivated(true)}>Load external video (YouTube)</Button>}</Box>}
        </Box>
        <Typography component="figcaption" variant="caption" sx={{mt:1}}><Box component="a" href={target.watch} target="_blank" rel="noopener noreferrer" sx={{color:roles.accent.link}}>Open video on YouTube</Box></Typography>
    </Box>;
}
/** CT21 materials stay in response order; text is content, files use authenticated binary transport. */
export function LiveLessonContent({markdown,materials,download,isCurrent}:{isCurrent:()=>boolean;markdown:string|null;materials:RelationalMaterial[];download:(id:string,signal:AbortSignal)=>Promise<BinaryDownload>}) {
    // minmax(0, 1fr): a long code line scrolls inside its CodeBlock instead of widening the reading column.
    return <Box sx={{display:'grid',gridTemplateColumns:'minmax(0, 1fr)',gap:3,minWidth:0}}>
        {markdown ? <MarkdownRenderer markdown={markdown} /> : materials.length===0 && <Typography sx={{color:'text.secondary'}}>No content has been added to this lesson yet.</Typography>}
        {materials.map(m=><Box component="section" key={m.id} aria-label={m.title}>
            <Typography component="h2" variant="h4" sx={{mb:1.5}}>{m.title}</Typography>
            {m.materialType==='text' ? <MarkdownRenderer markdown={m.textContent}/> : m.materialType==='external_video' ? <ExternalVideo key={m.externalVideoUrl} title={m.title} url={m.externalVideoUrl}/>
                : <><Typography variant="caption">PDF</Typography><FileDownloadButton label={`Download ${m.title}`} isCurrent={isCurrent} load={signal=>download(m.id,signal)}/></>}
        </Box>)}
    </Box>;
}
