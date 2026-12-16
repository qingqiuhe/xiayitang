import type { TextbookCode, TextbookMeta } from '../types/domain.ts'

export const TEXTBOOKS: Record<TextbookCode, TextbookMeta> = {
  L1: {
    code: 'L1',
    shortTitle: '一级课程指南',
    fullTitle: 'CASI Level 1 Course Guide（中英双语版）',
    language: '中英双语',
    edition: '2025 年 10 月更新版（29 页）',
    fileId: 'Level1_4Day_Translated_EN-CHN_CourseGuide',
    pages: 29,
    distributionNote: '本应用仅保留章节、印刷页码与原创中文摘要，不随公开包分发教材 PDF。如需查看原文，可自行选择本机持有的 PDF。',
  },
  RG: {
    code: 'RG',
    shortTitle: '技术手册',
    fullTitle: 'CASI Reference Guide（英文原版）',
    language: '英文',
    edition: '2021 年版（192 页）',
    fileId: 'CASI_Reference_Guide_2021',
    pages: 192,
    onlineBaseUrl: 'https://members.casi-acms.com/documents/Ref_Guide.pdf',
    distributionNote: '支持在线打开 CASI 公开页面或选择本机持有的 PDF；断网或页码跳转受限时，请按下方章节与印刷页码手动查阅。',
  },
  L2: {
    code: 'L2',
    shortTitle: '二级课程指南',
    fullTitle: 'CASI Level 2 Course Guide（中英双语版）',
    language: '中英双语',
    edition: '2025 年 10 月更新版（38 页）',
    fileId: 'Level2_5Day_Translated_EN-CHN_CourseGuide',
    pages: 38,
    distributionNote: '本应用仅保留章节、印刷页码与原创中文摘要，不随公开包分发教材 PDF。如需查看原文，可自行选择本机持有的 PDF。',
  },
}

export const ALPINE_CODE_URL = 'https://skisafety.ca/alpine-responsibility-code/'
