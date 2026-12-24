# Monitor Z

<p align="center"><img src="docs/banner.svg" alt="Monitor Z — Monitoramento e infraestrutura" width="840"></p>


## Sobre o projeto

O **Monitor Z** é um dos sistemas de monitoramento que desenvolvi no meu trabalho atual para ajudar a acompanhar a infraestrutura de TI de clientes. O objetivo é transformar os dados coletados pelo Zabbix em uma visão operacional rápida, permitindo identificar falhas de conectividade, alertas de backup e problemas em servidores e discos sem precisar navegar entre diversas ferramentas.

Este repositório apresenta uma **demonstração pública e independente** da interface. Os nomes, endereços, eventos, valores e estados exibidos são fictícios.

![Painel do Monitor Z com dados fictícios](docs/prints/painel-geral.png)

## O que o painel demonstra

| Módulo | Informações |
|---|---|
| Rede e Wi-Fi | Firewalls, APs, UniFi, Omada e dispositivos monitorados |
| Backups | Falhas, pendências, execução, conclusões e resultados deduzidos |
| Armazenamento | Espaço utilizado e estado dos HDs externos |
| Servidores | Sistema operacional, disponibilidade, versões e atualizações pendentes |
| Eventos | Linha do tempo cronológica e adaptável ao espaço disponível |
| Interface | Layout responsivo, pesquisa, tema claro/escuro e navegação por teclado |

## Outras telas

### Servidores

![Servidores simulados](docs/prints/servidores.png)

Organização por cliente fictício, estado de conectividade e informações de atualização. Os botões de atualização são apenas ilustrativos e permanecem desabilitados nesta versão.

### Dispositivos

![Dispositivos simulados](docs/prints/dispositivos.png)

Inventário por categoria com estado, último contato e IPs de documentação (192.0.2.0/24).

## Arquitetura conceitual

<p align="center"><img src="docs/arquitetura.svg" alt="Coleta Zabbix, processamento pela API e visualização web" width="840"></p>

Na solução original, a coleta usa o Zabbix, e uma API intermediária prepara a informação para o painel. Nesta demonstração, uma pequena aplicação Python simula as respostas da API localmente. A interface não consulta serviços externos e não executa comandos administrativos.

## Experimentar a demonstração

Requer Python 3. Não é necessário instalar bibliotecas adicionais, configurar Zabbix ou fornecer credenciais.

```bash
git clone https://github.com/jporco/monitor-z.git
cd monitor-z
python3 demo.py
```

Abra **http://127.0.0.1:8080** no navegador. Use **Q** ou o botão do cabeçalho para alternar as três telas. A pesquisa e o histórico de eventos funcionam com os dados simulados.

## Privacidade e escopo

Esta publicação é um projeto de portfólio. Ela não contém o backend de produção, configurações operacionais, nomes ou inventário de clientes reais, chaves, tokens, senhas ou endpoints internos. As três capturas foram renderizadas da demonstração com dados sintéticos, e não extraídas de telas de produção. Não é uma distribuição completa do sistema usado no trabalho.
