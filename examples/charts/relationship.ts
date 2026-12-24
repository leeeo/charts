import type { Example } from '../types.ts';

export const examples: Example[] = [{
  id: 'relationship-live',
  heading: '공시로 보는 회사 관계 (움직임)',
  note: '회사에 마우스를 올리거나 Tab으로 가면 그 회사의 선만 진하게 남고, 아래 글자에 지분 비율과 공시 건수가 나옵니다. 다른 회사를 중심으로 바꾸는 움직임은 onCenter 콜백을 연결한 앱에서만 켜집니다. 8개 회사만 DART 공시로 확인한 2026-12-24 기준 자료입니다.',
  wide: true,
  spec: {
    type: 'relationship',
    interactive: true,
    title: '삼성전자 관계 그래프',
    center: '005930',
    sizeLabel: '연결 자산총계 · 2025-12-31',
    unit: { suffix: '원' },
    sizeMax: 566942110000000,
    table: 'none',
    legend: false,
    nodes: [
      { id: '005930', label: '삼성전자', size: 566942110000000 },
      { id: '006400', label: '삼성SDI', size: 42255338580919 },
      { id: '009150', label: '삼성전기', size: 14595895255468 },
      { id: '277810', label: '레인보우로보틱스', size: 143305317623 },
      { id: '003070', label: '코오롱글로벌', size: 2958310102203 },
      { id: '013360', label: '일성건설', size: 379058455895 },
    ],
    links: [
      { source: '005930', target: '006400', kind: 'ownership', label: '기말 지분 19.4%' },
      { source: '005930', target: '009150', kind: 'ownership', label: '기말 지분 23.7%' },
      { source: '005930', target: '277810', kind: 'ownership', label: '기말 지분 35.0%' },
      { source: '003070', target: '005930', kind: 'supply', label: '공급계약 공시 10건' },
      { source: '013360', target: '005930', kind: 'supply', label: '공급계약 공시 2건' },
      { source: '003070', target: '013360', kind: 'industry', label: 'OpenDART 업종코드 41221' },
    ],
  },
}];
