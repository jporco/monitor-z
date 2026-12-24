from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs
from pathlib import Path
import json,time,sys
root=Path(__file__).resolve().parent / "demo"
def fixtures():
 now=int(time.time())
 clients=['Cartório Alfa','Cartório Beta','Cartório Gama','Cartório Delta','Cartório Épsilon','Laboratório Prisma','Rede Aurora','Escola Horizonte','Indústria Atlas','Empresa Boreal','Grupo Lumen','Clínica Vértice','Cooperativa Sol','Escritório Íris']
 def tile(name,status='up',**kw):return dict(name=name,status=status,**kw)
 fw=[tile(c,'down' if i==1 else 'check' if i==9 else 'up') for i,c in enumerate(clients)]
 fw += [tile(c+' · Filial '+str(i+1),'up') for i,c in enumerate(clients[:11])]
 aps=[tile(f'AP-{i:02}', 'down' if i in [6,18,27] else 'up') for i in range(1,41)]
 legacy={'ok':True,'ts':now,'devices':[tile('Switch principal'),tile('Gateway')],'aps':[tile(n,'down' if i==7 else 'up') for i,n in enumerate(['Recepção','Administrativo','Laboratório','Sala reuniões','Pavilhão 01','Pavilhão 02','Depósito','Expedição','Portaria','Refeitório','Sala técnica','Oficina','Salão','Pátio','Arquivo','Corredor'])]}
 omada=[tile(f'AP {["RECEPÇÃO","SALA 01","CORREDOR"][j]}','down' if (i,j)==(3,1) else 'up',site=c+' - APs Omada',clients=(i*3+j*7+1)%23) for i,c in enumerate(clients[5:11]) for j in range(2 if i%2 else 3)]
 flor=[tile('Térreo'),tile('1º Piso')]
 disks=[]
 for i,c in enumerate(clients[:14]):
  for j in range(4 if i<7 else 3):
   v=(24+i*13+j*21)%73+14
   if (i,j)==(4,2):v=96
   disks.append(dict(office=c,host=['Principal','Secundário','Arquivos','VM Backup'][j],full=f'{c} · Servidor {j+1}',fs=['C:\\','D:\\','/mnt/dados','/var/lib/backup'][j],pct=v,sample_kind='zabbix',sample_ts=now-40,level='crit' if v>=95 else 'warn' if v>=80 else 'ok',nodata=False))
 def job(i,j,state,ago=3600,dest='Nuvem',detail='',label=None):
  c=clients[i]
  d={'type':['Diário','Completo','Imagem Windows','Arquivos'][j%4], 'destination':dest,'status':state,'clock':now-ago,'detail':detail,'dateLabel':'Registro'}
  if label:d['statusLabel']=label
  if state=='deduced':d['evidence']='stable_inventory'
  return dict(host=c,hostid=str(30000+i),job=f'demo-{j}',eventid=f'demo-{i}-{j}-{state}',name='Backup '+d['type'],display=d,ok=state=='ok',clock=now-ago)
 good=[job(i,j,'ok',ago=(1900+i*400+j*1200) if j==0 else 85000+i*700,dest='HD externo' if j==1 else 'Nuvem') for i in range(14) for j in range(2)]
 fail=[job(i,2 if i%2 else 3,'fail',ago=(3600+i*600 if i<8 else 90000+i*600),dest='HD externo' if i in [0,2,4] else 'Nuvem',detail=['HD externo não detectado.','Falha de comunicação com o armazenamento.','O backup não terminou dentro da janela.','Destino temporariamente indisponível.'][i%4]) for i in range(11)]
 attention=[job(i,7,'unknown',ago=5000,dest='HD externo',detail='Verificar rotina',label='Sem registro atual') for i in [1,4,6,9,10,12]]
 wait=[job(0,5,'running',ago=1200,dest='Nuvem',label='Sem término'),job(7,5,'running',ago=900,dest='HD externo',label='Aguardando Nuvem')]
 deduced=[job(i,6,'deduced',ago=7200+i*900,dest='Nuvem') for i in [2,4,6,8,10,12]]
 events=[]
 names=['Firewall · Voltou a responder','ICMP: perda alta de pacotes','AP offline','Backup verificado','Pouco espaço em disco','Agente Zabbix sem dados','Firewall · Parou de responder','Backup diário concluído']
 for i in range(70):
  severity=[0,2,4,0,3,3,4,0][i%8]
  events.append(dict(eventid='demo-'+str(i),host=clients[i%len(clients)],name=names[i%len(names)],severity=severity,clock=now-60-i*265,opdata='Loss: 22%' if i%8==1 else '',recovered=severity==0,ok=severity==0))
 over={'ok':True,'ts':now,'kpi':{'hosts':130,'problems':20},'firewalls':fw,'aps':aps,'legacy':legacy,'omada':omada,'standalone_aps':flor,'disks':disks,'backups':good+fail+attention+wait+deduced,'backup_successes':good,'backup_failures':fail,'backup_deductions':deduced,'problems':[e for e in events[:20] if not e['recovered']],'connectivity':events[20:],'recoveries':[e for e in events[:20] if e['recovered']],'ui':''}
 hds={'ok':True,'ts':now,'hds':[dict(name=c,status=['up','check','down','unknown'][i%4],reason=['Cópia verificada','Aguardando conclusão','HD desconectado','Fora da janela'][i%4],eject_ready=i%4==0,eject_checked_at=now,eject_ready_until=now+55) for i,c in enumerate(clients[:9])]}
 servers=[]
 for i,c in enumerate(clients):
  for j in range(2 if i<11 else 3):
   win=(i+j)%3==0
   servers.append(dict(client=c,label=['Servidor Principal','Servidor Secundário','Servidor Aplicação'][j],probe='agent',status='down' if i==3 and j==0 else 'warn' if i in [1,6] and j==0 else 'up',last=now-(i+1)*22,os='Windows Server 2022 Standard 20348.1.amd64fre.fe_release.210507-1500 Build 20348.4400' if win else 'Proxmox VE 8.4.0',kernel='' if win else '6.8.12-17-pve',patches=(i+j)%5,updateSource='windows' if win else 'apt',winVersion='21H2' if win else '',wuSetup='pending' if i%2 else 'enabled',cache=now-1800,vm='',lastInstall=None,installTarget=None,installAllowed=False,warnings=['Uso de disco acima de 80%'] if i==6 and j==0 else []))
 devices=[]
 for typ,n,prefix in [('Terminais',42,'TERMINAL'),('Servidores e NAS',6,'SERVIDOR'),('Impressoras',9,'IMPRESSORA'),('Rede',8,'REDE'),('Outros computadores',10,'ESTAÇÃO'),('Somente IP ou nome genérico',4,'EQUIPAMENTO')]:
  for i in range(n):
   k=len(devices)
   devices.append(dict(kind=typ,name=f'{prefix}-{i+1:02}',status='down' if k%9==0 else 'unknown' if k%13==0 else 'up',last=now-(90 if k%9 else 90000),lastIp=f'192.0.2.{k+1}',lastIpAt=now-90,probe='ICMP'))
 return over,hds,servers,devices

class Handler(SimpleHTTPRequestHandler):
 def __init__(self,*a,**kw):super().__init__(*a,directory=str(root),**kw)
 def do_GET(self):
  u=urlparse(self.path)
  if u.path=='/wg-online.php':return self.js({'active':['VPN Exemplo']})
  if u.path=='/api.php':
   over,hds,servers,devices=fixtures()
   a=parse_qs(u.query).get('action',[''])[0]
   options={'overview':over,'hds':hds,'servers':{'ok':True,'rows':servers},'devices':{'ok':True,'rows':devices},'weather':{'ok':True,'temp':24,'icon':'cloud'},'dollar':{'ok':True,'bid':5.44},'radio':{'ok':True,'playing':False,'title':'Rádio · demonstração','detail':'Painel sem transmissão','volume':0}}
   return self.js(options.get(a,{'ok':False}))
  return super().do_GET()
 def js(self,x):
  b=json.dumps(x,ensure_ascii=False).encode();self.send_response(200);self.send_header('Content-Type','application/json');self.end_headers();self.wfile.write(b)
 def end_headers(self):
  self.send_header('Content-Security-Policy', "default-src 'self'; connect-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'")
  self.send_header('X-Content-Type-Options', 'nosniff')
  super().end_headers()
 def log_message(self,*a):pass
if __name__ == '__main__':
 port=int(sys.argv[1]) if len(sys.argv)>1 else 8080
 print(f'Monitor Z demo: http://127.0.0.1:{port}', flush=True)
 ThreadingHTTPServer(('127.0.0.1',port),Handler).serve_forever()
