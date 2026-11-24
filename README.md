# THE WOODS — Mundo Explorável em Three.js

**Disciplina:** Computação Gráfica  
**Instituição:** Instituto Federal de São Paulo (IFSP — Câmpus São João da Boa Vista)  
**Professor:** Gabriel M. Alves  
**Ano:** 2026  

---

## 1. Descrição do Projeto e Tema

**The Woods** é uma aplicação gráfica 3D interativa desenvolvida com **Three.js** e empacotada com **Vite**. O projeto propõe um mundo explorável de escopo delimitado imersivo: uma densa floresta noturna ambientada em um acampamento, com estética visual inspirada nos jogos clássicos de sobrevivência e aventura do final dos anos 1990 e início dos anos 2000 (*low-poly*).

O usuário controla em terceira pessoa um viajante esquelético que carrega um lampião dotado de iluminação cônica (*SpotLight*) e bulbo incandescente (*PointLight*), podendo ser ligado e desligado a qualquer momento. No coração da floresta, uma clareira abriga uma fogueira crepitante com oscilação orgânica de chamas e sombras pontuais, rodeada por troncos de assento, machado cravado na lenha, árvores ancestrais retorcidas e rochedos naturais que delimitam os caminhos do cenário.

---

## 2. Instruções de Execução

### Pré-requisitos
* **Node.js** (versão 18 ou superior)
* **npm** (gerenciador de pacotes incluso no Node.js)

### Instalação e Execução Local

1. Abra o terminal e entre na pasta do projeto:
   ```bash
   cd projeto
   ```

2. Instale as dependências:
   ```bash
   npm install
   ```

3. Inicie o servidor de desenvolvimento:
   ```bash
   npm run dev
   ```

4. Acesse o endereço informado no terminal (geralmente `http://localhost:5173/`) em um navegador moderno com suporte a WebGL 2.0.

### Build para Produção
Para gerar a versão otimizada de produção:
```bash
npm run build
npm run preview
```

---

## 3. Mapeamento de Controles

| Entrada / Tecla | Ação | Descrição Técnica |
|---|---|---|
| <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> / <kbd>Setas</kbd> | **Movimentação do Personagem** | Deslocamento relativo à orientação da câmera com colisão por eixo desacoplado |
| <kbd>Mouse</kbd> (Clique na tela) | **Câmera Orbital** | Ativa o modo *Pointer Lock* para rotação livre da câmera em 360° |
| <kbd>Q</kbd> / <kbd>E</kbd> | **Girar Câmera** | Rotação horizontal suave (2.0 rad/s) sem necessidade de mouse |
| <kbd>Scroll do Mouse</kbd> | **Zoom da Câmera** | Ajusta a distância orbital ideal com interpolação exponencial suave |
| <kbd>F</kbd> | **Ligar / Desligar Lampião** | Alterna em tempo real a fonte *SpotLight* e a luz radial do lampião |
| <kbd>F1</kbd> | **Diagnóstico: Frustum Culling** | Abre a visualização superior ortográfica com *CameraHelper* e marcadores |
| <kbd>F2</kbd> | **Diagnóstico: Wireframe Geral** | Ativa a renderização em malha de arame de todas as superfícies |
| <kbd>F3</kbd> | **Diagnóstico: Z-Buffer** | Aplica o shader de profundidade linearizada via `scene.overrideMaterial` |
| <kbd>F4</kbd> | **Back-Face Culling** | Alterna o descarte de faces traseiras (`THREE.FrontSide` vs `THREE.DoubleSide`) |
| <kbd>F5</kbd> | **Frustum Culling da GPU** | Alterna a propriedade `mesh.frustumCulled` para aferição de desempenho |
| <kbd>H</kbd> | **Ocultar / Exibir GUI** | Minimiza ou expande o painel de controles interativo *lil-gui* |
| <kbd>ESC</kbd> | **Liberar Mouse** | Sai do modo *Pointer Lock* restaurando o ponteiro convencional |

---

## 4. Modelos 3D Externos Integrados

Em conformidade estrita com o Requisito 3.1 do regulamento prático (**pelo menos 3 modelos externos com textura, sendo pelo menos um em OBJ e pelo menos um em glTF/GLB**), o projeto integra 5 modelos 3D externos no grafo de cena:

| Modelo 3D | Formato | Arquivos Associados | Função na Cena | Fonte / Autor e Licença |
|---|---|---|---|---|
| **Pedras Estilizadas** | **Wavefront OBJ** | `rock.obj`, `rock.mtl`, `rock_texture.png` | Formações rochosas dispersas e delimitadoras com colisão e sombras | [Stylized Rocks Pack](https://www.fab.com/listings/a0746c4b-428b-4556-b4c9-98f70c2a30d4) — Fab Standard License |
| **Árvore Ancestral** | **glTF / GLB** | `tree.glb` | Árvores retorcidas de grande porte como marcos visuais do terreno | [Low Poly Tree](https://www.fab.com/listings/053c6fcb-e8cf-403d-b596-b30635a574db) — Fab Standard License |
| **Fogueira 3D** | **glTF / GLB** | `campfire.glb` | Estrutura de lenha e pedras no centro do acampamento `(0, 0, 0)` | [Campfire Pack (Piloto Studio)](https://www.fab.com/listings/60766d11-a1c3-4c35-86f9-ea693e04b741) — Fab Standard License |
| **Machado no Tronco** | **glTF / GLB** | `axe.glb` | Machado de mineração cravado em um banco de madeira para narrativa visual | [Free Mining Pack](https://www.fab.com/listings/e034b038-207c-43f3-9815-0470e9f04a66) — Fab Standard License |
| **Esqueleto Viajante** | **glTF / GLB** | `skeleton.glb` | Personagem controlável em terceira pessoa portando o lampião | [Cartoon Skeleton Rigged](https://www.fab.com/listings/3228c708-56db-45d5-9b49-fe4f9c636bf2) — Fab Standard License |

### Integração Técnica dos Formatos
* **Carregamento OBJ + MTL**: Realizado com `MTLLoader` para pré-carregamento dos parâmetros de reflectância e atlas de textura difusa PNG, associado sequencialmente ao `OBJLoader` para reconstrução das coordenadas de vértice, normais e coordenadas de mapeamento UV.
* **Carregamento glTF/GLB**: Realizado com `GLTFLoader`, mantendo hierarquia de nós, transformações de matriz e malhas rígidas e *skinned* com ativação de `castShadow` e `receiveShadow` em todas as folhas do grafo de cena.

---

## 5. Materiais e Texturização PBR

A cena utiliza mapeamento UV e materiais fisicamente baseados (*Physically Based Rendering — MeshStandardMaterial*) com múltiplos canais de textura:

1. **Terreno (Grama Florestal)**:
   * **Color Map (Albedo)**: `diffuse.jpg` em espaço sRGB (`SRGBColorSpace`).
   * **Normal Map**: `normal.exr` de alta precisão vetorial (32-bit float) configurado em `NoColorSpace`.
   * **Roughness Map**: `roughness.exr` para modulação fina de rugosidade superficial.
   * **Mapeamento UV**: Repetição (*wrapS* e *wrapT = RepeatWrapping*) com escala 12×12 e filtragem anisotrópica.
2. **Casca de Árvore e Troncos**:
   * Texturas de casca aplicadas nos troncos procedurais instanciados e nos bancos de assento: `diffuse.jpg`, `normal.exr` e `roughness.jpg`.
3. **Metal do Lampião**:
   * Superfície metálica com `diffuse.jpg`, `normal.exr`, `roughness.jpg`, metalicidade definida em `0.8` e rugosidade `0.35`.
4. **Pedras Estilizadas (OBJ)**:
   * Atlas de textura difusa mapeado por coordenadas UV específicas com reflectância difusa ajustada para pedra natural.

### Justificativa dos Mapas EXR
Arquivos OpenEXR armazenam dados em ponto flutuante contínuo, prevenindo artefatos de faixas (*banding*) e quantização em normais sob ângulos rasantes de luz, garantindo relevo crível no solo e nos troncos mesmo sob o luar fraco.

---

## 6. Iluminação Justificada e Sombras

O projeto conta com **quatro tipos distintos de fontes luminosas**, cada qual com papel ótico e estético justificado:

```
                  [Luar: DirectionalLight] (Luz paralela fria, sombras ortográficas móveis)
                           |
                           v
    [Luz Ambiente: HemisphereLight] (Céu azul noturno / Solo terroso escuro)
                           |
     +---------------------+---------------------+
     |                                           |
     v                                           v
[Fogueira: PointLight]                  [Lampião: SpotLight + PointLight]
(Luz pontual quente, oscilante)        (Luz cônica focal com sombras longas)
```

1. **Luz Hemisférica (`HemisphereLight`)**:
   * **Cores**: Céu `#3a4b66` (azul acinzentado noturno) e chão `#181410` (marrom escuro terroso).
   * **Intensidade**: 0.85.
   * **Justificativa**: Evita que zonas não iluminadas diretamente pelo luar se tornem pretas absolutas (ausência de luz física irrealista), simulando o espalhamento da abóbada celeste noturna.
2. **Luz Direcional do Luar (`DirectionalLight`)**:
   * **Cor**: `#9db9ff` (azul pálido lunar).
   * **Intensidade**: 0.8.
   * **Sombras**: `castShadow = true`, mapa de sombra de 1024×1024 pixels com algoritmo `PCFSoftShadowMap`.
   * **Frustum da Câmera de Sombra**: Ortográfico (`left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 80, bias: -0.0005`). A fonte e seu alvo acompanham o deslocamento do jogador, garantindo densidade constante de texels de sombra na área ao redor do personagem sem desperdício de memória de vídeo.
3. **Luz Pontual da Fogueira (`PointLight`)**:
   * **Cor**: `#ff7928` (laranja avermelhado quente).
   * **Intensidade**: 8.0 com atenuação física quadrática (`distance = 20, decay = 2`).
   * **Sombras**: Projeta sombras de 512×512 pixels nos troncos ao redor.
   * **Oscilação (Flickering)**: Modulação periódica e estocástica em tempo real (`0.85 + rand * 0.3`) sincronizada com a pulsação senoidal da malha da chama.
4. **Luz Focal do Lampião (`SpotLight` + `PointLight`)**:
   * **SpotLight**: Cor `#ffe082`, intensidade 12.0, ângulo cônico de $\frac{\pi}{4.2}$ radianos e penumbra de 50%, projetando sombras projetadas à frente do personagem para iluminar a mata fechada.
   * **PointLight do Bulbo**: Pequena luz local de apoio (intensidade 2.5, raio de 4 unidades) para iluminar a própria mão e o corpo do personagem.
   * **Interatividade**: Pode ser ligada e desligada com a tecla <kbd>F</kbd> ou pelo painel GUI.

---

## 7. Câmera, Navegação e Independência de Frame Rate

### Independência de Frame Rate (Requisito 3.2)
A velocidade de translação (5.0 unidades/segundo) e rotação (2.0 radianos/segundo) é calculada estritamente com **`THREE.Timer`**, chamando `timer.update()` exatamente uma vez por quadro antes da leitura do intervalo `timer.getDelta()`:
```javascript
const timer = new Timer();

function animate() {
  requestAnimationFrame(animate);

  timer.update();
  const delta = Math.min(timer.getDelta(), 0.05);
  const elapsed = timer.getElapsed();

  // Deslocamento rigorosamente proporcional a delta
  const nextX = player.position.x + moveDirection.x * moveSpeed * delta;
  const nextZ = player.position.z + moveDirection.z * moveSpeed * delta;
  ...
}
```

### Câmera Orbital com Amortecimento e Anticolisão
* A câmera segue o jogador utilizando coordenadas esféricas (`yaw` e `pitch`).
* Um teste de interseção de raios geométricos contra todos os cilindros de colisão do cenário impede que a câmera atravesse troncos, folhagens ou penetre abaixo do nível do solo ($y \ge 0.4$), encurtando a distância orbital dinamicamente e restaurando-a suavemente via interpolação exponencial (`1 - exp(-rate * delta)`).

---

## 8. Modo Diagnóstico do Pipeline Gráfico

O projeto implementa integralmente os **5 requisitos do modo diagnóstico** descritos na Seção 3.3:

1. **Alternância de Wireframe (<kbd>F2</kbd> / GUI)**:
   * Percorre a hierarquia de objetos ativos na cena e comuta `material.wireframe = true/false`, preservando em uma estrutura `Map` o estado individual original de cada material.
2. **Visualização do Z-Buffer / Profundidade Linear (<kbd>F3</kbd> / GUI)**:
   * Ativa um shader customizado via `scene.overrideMaterial` que lineariza a profundidade do espaço de visão:
     $$\text{linearDepth} = \text{clamp}\left(\frac{-\text{viewPosition.z} - \text{near}}{\text{far} - \text{near}}, 0.0, 1.0\right)$$
   * Compatível com geometrias convencionais e malhas instanciadas (`#ifdef USE_INSTANCING`).
3. **Ligar/Desligar Back-Face Culling (<kbd>F4</kbd> / GUI)**:
   * Altera dinamicamente a propriedade `material.side` entre `THREE.FrontSide` (descarte ativado na GPU) e `THREE.DoubleSide` (descarte desativado, desenhando ambas as faces dos polígonos).
4. **Exibição do Frustum com CameraHelper em Vista Superior (<kbd>F1</kbd> / GUI)**:
   * Renderiza em um *inset* superior (canto inferior direito) a projeção ortográfica do terreno.
   * Utiliza o utilitário oficial **`THREE.CameraHelper`** para desenhar o frustum 3D real da câmera principal, além da projeção 2D das arestas no solo e marcadores de classificação (verde para árvores dentro do frustum e vermelho para árvores fora do frustum).
5. **Contadores de `renderer.info` com e sem Frustum Culling (<kbd>F5</kbd> / GUI)**:
   * Exibe em tempo real:
     * **Draw Calls** (`renderer.info.render.calls`)
     * **Triângulos Renderizados** (`renderer.info.render.triangles`)
     * **Geometrias na Memória** (`renderer.info.memory.geometries`)
     * **Texturas na Memória** (`renderer.info.memory.textures`)
   * O atalho <kbd>F5</kbd> ou checkbox na GUI comuta a propriedade `mesh.frustumCulled = true/false` em todas as malhas, evidenciando como a contagem de triângulos e chamadas de desenho sobe quando o teste de frustum culling da GPU é suprimido.

---

## 9. Caso de Diagnóstico: O Problema de Precisão do Z-Buffer

### Descrição do Problema
O Z-buffer em pipelines gráficos de perspectiva armazena coordenadas de profundidade normalizadas em espaço NDC ($[0, 1]$ ou $[-1, 1]$). A relação entre a profundidade real na visão da câmera ($z_{eye}$) e a profundidade na projeção é **não-linear**:

$$z_{ndc} = \frac{\text{far} + \text{near}}{\text{far} - \text{near}} + \frac{2 \cdot \text{far} \cdot \text{near}}{z_{eye} \cdot (\text{far} - \text{near})}$$

Quando o plano próximo ($\text{near}$) é configurado para um valor excessivamente pequeno (ex: $0.0001$) na tentativa de evitar cortes em objetos colados na lente, a curva hiperbólica se torna quase vertical perto de zero. Como consequência:
* Mais de **80% a 90% de toda a resolução de bits do Z-buffer** é gasta no primeiro metro de distância.
* Para distâncias médias e longas (a partir de 10 metros), a distância numérica entre planos adjacentes se torna menor do que a precisão de ponto flutuante do buffer de profundidade.
* Ocorre o fenômeno de **Z-Fighting** (cintilação estocástica), onde superfícies coplanares ou muito próximas (como o plano do chão e a base dos troncos) disputam o mesmo pixel a cada quadro.

### Resolução Aplicada no Projeto
1. **Calibração das Distâncias de Corte**:
   * O valor de $\text{near}$ foi ajustado para `0.1` e $\text{far}$ para `150.0`.
   * Essa proporção ($\frac{\text{far}}{\text{near}} = 1500$) preserva precisão sub-milimétrica em toda a clareira do acampamento e floresta, eliminando por completo o *z-fighting*.
2. **Inspeção Visual**:
   * O modo de diagnóstico de Z-Buffer (<kbd>F3</kbd>) lineariza matematicamente essa faixa na escala de 0 a 50 unidades, permitindo que a equipe comprove visualmente a distribuição uniforme de tons de cinza do personagem até o horizonte.

---

## 10. Divisão de Trabalho da Equipe

Conforme formalizado na entrega do Marco M0:

* **Fernando**: Responsável pela arquitetura do pipeline gráfico, configuração do renderer e carregamento/integração dos modelos 3D externos (OBJ, GLTF, MTL e texturas associadas).
* **Lucas**: Responsável pela texturização PBR dos modelos (mapas de difusão, normal maps EXR e rugosidade), configuração das quatro fontes de luz, cálculo e sintonia de sombras (*PCFSoftShadowMap*).
* **Luiz**: Responsável pela elaboração do design de ambiente, sistema de navegação orbital e anticolisão da câmera em terceira pessoa, implementação do modo diagnóstico (*Frustum*, *Z-Buffer*, *Wireframe*, contadores *renderer.info*), produção do vídeo de apresentação e redação da documentação técnica no `README.md`.

---

## 11. Nota de Transparência sobre o Uso de Inteligência Artificial

Em conformidade com as diretrizes do curso:

* **O que foi solicitado à IA**:
  * Auxílio na conversão e adequação dos modelos externos de formato poligonal para Wavefront OBJ e glTF/GLB autocontidos.
  * Apoio na estruturação do shader de profundidade linearizada do modo diagnóstico para suporte a `InstancedMesh`.
  * Criação do código de mapeamento dos contadores estatísticos em tempo de execução com *lil-gui*.
* **O que foi validado e ajustado manualmente pela equipe**:
  * Calibração de raios e alturas dos colisores físicos do cenário para impedir que o personagem ou a câmera travem.
  * Ajuste fino das cores, intensidade e raio de atenuação da fogueira e do lampião para manter o clima noturno envolvente.
  * Correção do cálculo do vetor de visão da câmera orbital independente da rotação do corpo do personagem.
* **O que foi descartado**:
  * Malhas externas excessivamente densas que causavam quedas de desempenho.
  * Sistemas de pós-processamento com *bloom* exagerado que fugiam do estilo gráfico nostálgico *low-poly* delimitado na proposta.

---

## 12. Vídeo de Demonstração

* **Duração:** ~90 segundos (entre 60 e 120 segundos)  
* **Apresentação em Vídeo:** [Link do Vídeo no YouTube / GitHub Releases](https://youtu.be/SEU_LINK_AQUI) *(Adicionar link definitivo antes da entrega final)*
