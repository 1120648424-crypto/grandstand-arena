export const teamGroups={
 '中国足球':{'北京国安':'#159447','上海海港':'#e31d2a','上海申花':'#2d5fa8','山东泰山':'#f5c400','成都蓉城':'#e52b32','浙江队':'#198c9c','河南队':'#f2a900','天津津门虎':'#1f6fb2'},
 '英超足球':{'Arsenal':'#db0007','Aston Villa':'#670e36','Bournemouth':'#da291c','Brentford':'#e30613','Brighton':'#0057b8','Chelsea':'#034694','Crystal Palace':'#1b458f','Everton':'#003399','Fulham':'#000000','Leeds United':'#ffcd00','Liverpool':'#c8102e','Manchester City':'#6cabdd','Manchester United':'#da291c','Newcastle United':'#241f20','Nottingham Forest':'#e53233','Sunderland':'#eb172b','Tottenham':'#132257','West Ham':'#7a263a','Wolverhampton':'#fdb913','Burnley':'#6c1d45'},
 'NBA 篮球':{'Atlanta Hawks':'#e03a3e','Boston Celtics':'#007a33','Brooklyn Nets':'#000000','Charlotte Hornets':'#1d1160','Chicago Bulls':'#ce1141','Cleveland Cavaliers':'#860038','Dallas Mavericks':'#00538c','Denver Nuggets':'#0e2240','Detroit Pistons':'#c8102e','Golden State Warriors':'#1d428a','Houston Rockets':'#ce1141','Indiana Pacers':'#002d62','LA Clippers':'#c8102e','Los Angeles Lakers':'#fdb927','Memphis Grizzlies':'#5d76a9','Miami Heat':'#98002e','Milwaukee Bucks':'#00471b','Minnesota Timberwolves':'#0c2340','New Orleans Pelicans':'#0c2340','New York Knicks':'#006bb6','Oklahoma City Thunder':'#007ac1','Orlando Magic':'#0077c0','Philadelphia 76ers':'#006bb6','Phoenix Suns':'#1d1160','Portland Trail Blazers':'#e03a3e','Sacramento Kings':'#5a2d81','San Antonio Spurs':'#c4ced4','Toronto Raptors':'#ce1141','Utah Jazz':'#002b5c','Washington Wizards':'#002b5c'},
 '中国英雄联盟':{'BLG':'#f1f6ff','JDG':'#c49b3a','TES':'#ed1c24','EDG':'#111111','IG':'#000000','WBG':'#e60012','LNG Esports':'#0b2e5c','OMG':'#111111','TT Gaming':'#5e2a84','LGD Gaming':'#d71920','AL':'#f04a23','FPX':'#e1251b'},
 '韩国英雄联盟 · LCK':{'T1':'#181920','Gen.G':'#16161b','Hanwha Life Esports':'#ed6623','Dplus KIA':'#172531','KT Rolster':'#b9172d','BNK FEARX':'#f8d34b','Nongshim RedForce':'#a61c32','Kiwoom DRX':'#2549bb','DN SOOPers':'#183e42','HANJIN BRION':'#125046'},
 '中国无畏契约':{'EDward Gaming':'#111111','Bilibili Gaming':'#00a9e0','Xi Lai Gaming':'#ef3b39','Wolves Esports':'#30353b','Nova Esports':'#e9333f','TYLOO':'#d2383f','All Gamers':'#f04b32','JDG Esports':'#c49b3a'},
 '中国 CS2':{'TYLOO':'#d2383f','Lynn Vision':'#65bad2','Rare Atom':'#8869e3','NKT':'#cf283c','JiJieHao':'#fc9150','Wings Up':'#f5a623'}
};
export const teams={'自由配色':'#ff8038',...Object.assign({},...Object.values(teamGroups))};

// Colour and cut references for the supporter kits. Keys are the saved team names.
const nba=teamGroups['NBA 篮球'];
const football=[...Object.keys(teamGroups['中国足球']),...Object.keys(teamGroups['英超足球'])];
const basketballAccents=[
 '#fdb927','#e8ece9','#ffffff','#24b6ba','#ffffff','#fdbb30',
 '#b8c4ca','#fec524','#1d42ba','#ffc72c','#e2e2e2','#fdbb30',
 '#1d428a','#552583','#eae3c7','#f9a01b','#eee1c6','#78be20',
 '#c8102e','#f58426','#ef3b24','#c4ced4','#ed174c','#e56020',
 '#111820','#b5b9bd','#141414','#141414','#f7ee2b','#e31837'
];
const footballAccents=[
 '#ffdf37','#ffffff','#f4485d','#e55922','#f7e5b9','#c8f16c','#a62336','#e9edf6',
 '#ffffff','#8dd0ef','#191a20','#ffffff','#ffffff','#f6f9ff','#de2146','#ffffff',
 '#e7e9f2','#233568','#f4f9ee','#ffffff','#1b222a','#ffffff','#ffffff','#f9f8f3',
 '#a9dbfa','#a6d8ef','#171b21','#9ed8ee'
];
const esportsAccents={
 BLG:'#32bce6', JDG:'#f8e4b5', TES:'#161d2c', EDG:'#dd244f', IG:'#eceff4', WBG:'#191d27',
 'LNG Esports':'#72daf2', OMG:'#ef603d', 'TT Gaming':'#7fe4ef', 'LGD Gaming':'#fff3e9', AL:'#241a32', FPX:'#fcb333',
 'EDward Gaming':'#f45565', 'Bilibili Gaming':'#e6faff', 'Xi Lai Gaming':'#fff0dc', 'Wolves Esports':'#fdb913',
 'Nova Esports':'#f4ebef', TYLOO:'#f6d7b0', 'All Gamers':'#fff3de', 'JDG Esports':'#fcde8d',
 'Lynn Vision':'#1d3d6d', 'Rare Atom':'#dfd3ff', NKT:'#f4f4ef', JiJieHao:'#323156', 'Wings Up':'#2b2434',
 T1:'#eb2548', 'Gen.G':'#c9aa5b', 'Hanwha Life Esports':'#161b27', 'Dplus KIA':'#7feadf',
 'KT Rolster':'#f6eee5', 'BNK FEARX':'#172126', 'Nongshim RedForce':'#fff3ef', 'Kiwoom DRX':'#c7ddff',
 'DN SOOPers':'#61e1ba', 'HANJIN BRION':'#c8f18c'
};
const shortNames={
 BLG:'BILIBILI GAMING', 'Los Angeles Lakers':'LAKERS', 'Golden State Warriors':'WARRIORS',
 'Hanwha Life Esports':'HANWHA LIFE', 'Nongshim RedForce':'RED FORCE', 'Dplus KIA':'DPLUS KIA',
 'DN SOOPers':'DN SOOPERS', 'HANJIN BRION':'BRION', 'Kiwoom DRX':'DRX',
 'Portland Trail Blazers':'BLAZERS', 'Philadelphia 76ers':'SIXERS'
};
const basketballNames=Object.keys(nba);
const signaturePatterns={
 Arsenal:'raglan', 'Aston Villa':'raglan', Bournemouth:'stripes', Brentford:'stripes',
 Brighton:'stripes', 'Newcastle United':'stripes', 'Crystal Palace':'stripes',
 'Nottingham Forest':'pin', Sunderland:'stripes', 'Manchester City':'sash',
 'Los Angeles Lakers':'side', 'Golden State Warriors':'side', 'Chicago Bulls':'side',
 'Charlotte Hornets':'pin', 'Orlando Magic':'pin', 'Toronto Raptors':'chevron',
 'Portland Trail Blazers':'sash'
};
export function teamKit(team){
 const basketball=basketballNames.indexOf(team), club=football.indexOf(team);
 const sport=basketball>=0?'basketball':club>=0?'football':'esports';
 const accent=basketballAccents[basketball]??footballAccents[club]??esportsAccents[team]??'#e4edf5';
 const label=shortNames[team]??(basketball>=0?team.split(' ').at(-1):team);
 const styles=basketball>=0?['side','pin','band']:club>=0?['sash','stripes','hoops','sleeves']:['fang','wave','chevron'];
 const hash=[...(team??'')].reduce((sum,ch)=>sum+ch.codePointAt(0),0);
 const style=signaturePatterns[team]??styles[hash%styles.length];
 return {team,sport,accent,label,style,number:team==='Los Angeles Lakers'?'3':team==='Golden State Warriors'?'30':'07',color:teams[team]};
}
