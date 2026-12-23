const snippet = `<pre><code class="language-js">function visit(tile) {
  if (footprintDistance(tile, focus) &gt; radius) return;

  const refine = tile.level &lt; MAX_LEVEL
    &amp;&amp; cameraDistance(tile, eye) &lt; splitDistance(tile.level);

  if (refine) childrenOf(tile).forEach(visit);
  else wanted.add(tile);
}

for (const tile of resident) {
  const age = frame - tile.lastWanted;
  if (age &gt; EVICT_AFTER) dispose(tile);
}</code></pre>`;

export const COPY = {
  en: {
    htmlLang: 'en',
    title: 'Math Behind the Pipeline',
    navLabel: 'Chapters',
    close: 'Close',
    chapters: {
      tree: 'Quadtree',
      footprint: 'Footprint',
      wanted: 'Wanted',
      resident: 'Resident and evicted',
      buildings: 'Stable buildings',
      code: 'In code',
    },
    fig: {
      tiles: (n) => (n === 1 ? '1 tile' : `${n} tiles`),
      size: (n) => `${n} units wide`,
      vertices: (n) => `${n} vertices`,
      footprintLabel: 'Map of terrain tiles. Drag, or use the arrow keys, to move the focus point c.',
      wantedLabel: 'Map of selected tiles. Drag, or use the arrow keys, to move the camera.',
      radius: 'Visible radius',
      threshold: 'Split threshold',
      altitude: 'Camera altitude',
      keep: 'keep tile T',
      reject: 'reject tile T',
      camera: 'camera',
      level: 'Level',
      splitsWithin: 'Splits within',
      wantedTiles: 'Wanted tiles',
      never: 'never',
      total: (wanted, uniform) => `<strong>${wanted}</strong> tiles cover the footprint. Full detail everywhere would take <strong>${uniform}</strong>.`,
      opacity: 'Tile opacity',
      frames: 'Frames since the tile was last wanted',
      phases: { cached: 'Cached', evicting: 'Marked for eviction', gone: 'Disposed' },
      readout: (frame, phase, opacity) => `Frame ${frame}: ${phase.toLowerCase()}${opacity === null ? '' : `, opacity ${opacity.toFixed(2)}`}`,
      decayLabel: 'Line chart of tile opacity over the 26 frames after a tile stops being wanted.',
      added: (n) => `+${n} new`,
      buildings: (n) => `${n} buildings`,
    },
    body: `
      <header class="lesson-hero">
        <h2 id="math-title">Math Behind the Pipeline</h2>
        <p>Every frame, the simulation decides which pieces of terrain deserve detail. Five small rules make that decision, and each figure below runs the same code as the scene behind this page.</p>
      </header>

      <section data-chapter="tree">
        <h3>One terrain, four resolutions</h3>
        <p>Hierarchical Level of Detail stores terrain as a quadtree. A tile at level $l$ splits into four children, so each child covers a quarter of the area at half the width.</p>
        <div class="lesson-eq">
          <div>$$s_l = \\frac{s_0}{2^l}$$</div>
          <dl>
            <dt>$s_l$</dt><dd>tile width at level $l$</dd>
            <dt>$s_0$</dt><dd>root tile width, 256 units</dd>
          </dl>
        </div>
        <figure>
          <div data-figure="terrain"></div>
          <figcaption>The same root tile at each level, with height exaggerated. Finer levels catch ridges that the coarse mesh cuts straight through, and they pay for it in vertices.</figcaption>
        </figure>
      </section>

      <section data-chapter="footprint">
        <h3>Is the tile close enough to matter?</h3>
        <p>The first test discards everything outside the visible radius. It measures from the focus point to the <em>nearest point</em> of the tile, because a large tile can reach into view while its center is still far away.</p>
        <div class="lesson-eq">
          <div>$$d_{AABB}(c, T) \\le r$$</div>
          <dl>
            <dt>$c$</dt><dd>focus point of the camera</dd>
            <dt>$T$</dt><dd>axis-aligned bounds of the tile</dd>
            <dt>$r$</dt><dd>visible radius</dd>
          </dl>
        </div>
        <figure>
          <div data-figure="footprint"></div>
          <figcaption>Drag $c$ around. A tile lights up as soon as the circle touches any part of it.</figcaption>
        </figure>
      </section>

      <section data-chapter="wanted">
        <h3>How much detail does it deserve?</h3>
        <p>A surviving tile splits when the camera is nearer than its split distance. That distance halves at every level, so only tiles close to the camera keep splitting.</p>
        <div class="lesson-eq">
          <div>$$d < \\frac{k\\,r\\,\\tau}{2^l}$$</div>
          <dl>
            <dt>$d$</dt><dd>distance from camera to tile center, altitude included</dd>
            <dt>$\\tau$</dt><dd>split threshold slider</dd>
            <dt>$k$</dt><dd>fixed scale, 2.65</dd>
          </dl>
        </div>
        <figure>
          <div data-figure="wanted"></div>
          <figcaption>Drag the camera across the map. The figure starts from your current view and slider values. Inside a dashed ring, tiles of that level split.</figcaption>
        </figure>
        <h4>Why this works as an error test</h4>
        <p>Renderers usually split on screen-space error, the size in pixels of the mistake a coarse mesh makes:</p>
        <div class="lesson-eq">
          <div>$$SSE \\approx \\frac{e_l\\,h}{2d\\tan(\\phi/2)}$$</div>
          <dl>
            <dt>$e_l$</dt><dd>geometric error, taken as $0.1\\,s_l$</dd>
            <dt>$h$</dt><dd>viewport height in pixels</dd>
            <dt>$\\phi$</dt><dd>vertical field of view</dd>
          </dl>
        </div>
        <p>Both $e_l$ and the split distance halve with each level, so their ratio stays constant. The distance rule is therefore the same as one fixed pixel error for every level. Hover a tile in the scene to compare its current SSE with that threshold.</p>
      </section>

      <section data-chapter="resident">
        <h3>What happens to tiles you leave behind?</h3>
        <p>Wanted tiles join the resident set, which holds everything with live GPU resources. A tile that stops being wanted is not deleted at once, since a small camera move could bring it straight back.</p>
        <p>It fades and stays cached for 18 frames. If nothing asks for it by then it turns red, and after frame 26 its geometry and materials are released.</p>
        <figure>
          <div data-figure="decay"></div>
          <figcaption>Opacity of one abandoned tile. It becomes slightly more visible again when marked, so you can spot evictions in the scene.</figcaption>
        </figure>
      </section>

      <section data-chapter="buildings">
        <h3>Why don’t the buildings jump around?</h3>
        <p>Each world-space cell gets a priority $q = H(i,j,s)$, hashed from its coordinates and a fixed seed. The priority never changes. Level of detail only moves the cutoff that decides which cells are drawn.</p>
        <div class="lesson-eq">
          <div>$$B_l(i,j) = \\bigl[\\,q < \\rho_l\\,u(x,z)\\,\\bigr]$$</div>
          <dl>
            <dt>$\\rho_l$</dt><dd>density at level $l$: 5%, 18%, 50%, 100%</dd>
            <dt>$u$</dt><dd>urban field that forms districts</dd>
          </dl>
        </div>
        <p>Because $\\rho_0 < \\rho_1 < \\rho_2 < \\rho_3$, every level contains all the buildings of the level before it. A slope test then removes anything on ground that is too steep.</p>
        <figure>
          <div data-figure="buildings"></div>
          <figcaption>One 128-unit block seen from above. Color shows the level at which each building first appears.</figcaption>
        </figure>
      </section>

      <section data-chapter="code">
        <h3>The whole pipeline</h3>
        <p>Put together, the rules fit in one recursive function and one cleanup loop.</p>
        ${snippet}
      </section>
    `,
  },

  zhTW: {
    htmlLang: 'zh-Hant',
    title: '管線背後的數學',
    navLabel: '章節',
    close: '關閉',
    chapters: {
      tree: '四元樹',
      footprint: '可視範圍',
      wanted: '目標解析度',
      resident: '常駐與淘汰',
      buildings: '穩定的建築',
      code: '程式碼',
    },
    fig: {
      tiles: (n) => `${n} 個圖磚`,
      size: (n) => `邊長 ${n} 單位`,
      vertices: (n) => `${n} 個頂點`,
      footprintLabel: '地形圖磚俯視圖。拖曳或使用方向鍵移動焦點 c。',
      wantedLabel: '圖磚選取結果俯視圖。拖曳或使用方向鍵移動相機。',
      radius: '可視半徑',
      threshold: '切分門檻',
      altitude: '相機高度',
      keep: '保留圖磚 T',
      reject: '捨棄圖磚 T',
      camera: '相機',
      level: '層級',
      splitsWithin: '切分距離',
      wantedTiles: '目標圖磚',
      never: '不再切分',
      total: (wanted, uniform) => `目前用 <strong>${wanted}</strong> 個圖磚覆蓋可視範圍。若全部使用最高細節，需要 <strong>${uniform}</strong> 個。`,
      opacity: '圖磚不透明度',
      frames: '離開目標集合後經過的影格數',
      phases: { cached: '快取中', evicting: '標記淘汰', gone: '已釋放' },
      readout: (frame, phase, opacity) => `第 ${frame} 影格：${phase}${opacity === null ? '' : `，不透明度 ${opacity.toFixed(2)}`}`,
      decayLabel: '折線圖：圖磚離開目標集合後 26 個影格內的不透明度變化。',
      added: (n) => `新增 ${n} 棟`,
      buildings: (n) => `共 ${n} 棟`,
    },
    body: `
      <header class="lesson-hero">
        <h2 id="math-title">管線背後的數學</h2>
        <p>模擬的每個影格都要決定哪些地形值得畫得更細。做決定的是五條簡單的規則，下面每張圖執行的程式碼，都和這個頁面後方的場景相同。</p>
      </header>

      <section data-chapter="tree">
        <h3>同一片地形，四種解析度</h3>
        <p>階層式細節層級把地形存成四元樹。第 $l$ 層的圖磚會切成四個子圖磚，每個子圖磚的邊長減半，面積是原本的四分之一。</p>
        <div class="lesson-eq">
          <div>$$s_l = \\frac{s_0}{2^l}$$</div>
          <dl>
            <dt>$s_l$</dt><dd>第 $l$ 層的圖磚邊長</dd>
            <dt>$s_0$</dt><dd>根圖磚邊長，256 單位</dd>
          </dl>
        </div>
        <figure>
          <div data-figure="terrain"></div>
          <figcaption>同一個根圖磚在各層級的樣子，高度經過誇張處理。粗網格會直接削平的稜線，細的層級能保留下來，代價是更多頂點。</figcaption>
        </figure>
      </section>

      <section data-chapter="footprint">
        <h3>這個圖磚近到需要處理嗎？</h3>
        <p>第一道測試會捨棄可視半徑以外的圖磚。距離是從焦點量到圖磚上<em>最近的一點</em>，因為大圖磚的中心可能還很遠，邊緣卻已經進入視野。</p>
        <div class="lesson-eq">
          <div>$$d_{AABB}(c, T) \\le r$$</div>
          <dl>
            <dt>$c$</dt><dd>相機的焦點</dd>
            <dt>$T$</dt><dd>圖磚的軸對齊邊界</dd>
            <dt>$r$</dt><dd>可視半徑</dd>
          </dl>
        </div>
        <figure>
          <div data-figure="footprint"></div>
          <figcaption>拖曳 $c$ 試試看。圓形只要碰到圖磚的任何一處，圖磚就會亮起。</figcaption>
        </figure>
      </section>

      <section data-chapter="wanted">
        <h3>它值得多少細節？</h3>
        <p>通過測試的圖磚，在相機距離小於切分距離時會繼續切分。切分距離每一層減半，所以只有靠近相機的圖磚會一路切到最細。</p>
        <div class="lesson-eq">
          <div>$$d < \\frac{k\\,r\\,\\tau}{2^l}$$</div>
          <dl>
            <dt>$d$</dt><dd>相機到圖磚中心的距離，包含高度</dd>
            <dt>$\\tau$</dt><dd>切分門檻滑桿</dd>
            <dt>$k$</dt><dd>固定係數 2.65</dd>
          </dl>
        </div>
        <figure>
          <div data-figure="wanted"></div>
          <figcaption>在地圖上拖曳相機。初始狀態取自你目前的視角與滑桿數值。該層級的圖磚位在虛線圈內時就會切分。</figcaption>
        </figure>
        <h4>為什麼這等於誤差測試</h4>
        <p>渲染器通常依螢幕空間誤差決定是否切分，也就是粗網格造成的偏差在畫面上佔幾個像素：</p>
        <div class="lesson-eq">
          <div>$$SSE \\approx \\frac{e_l\\,h}{2d\\tan(\\phi/2)}$$</div>
          <dl>
            <dt>$e_l$</dt><dd>幾何誤差，這裡取 $0.1\\,s_l$</dd>
            <dt>$h$</dt><dd>視窗高度（像素）</dd>
            <dt>$\\phi$</dt><dd>垂直視角</dd>
          </dl>
        </div>
        <p>$e_l$ 和切分距離都是每層減半，兩者的比值因此固定不變。換句話說，這條距離規則等同於對所有層級使用同一個像素誤差上限。把游標移到場景中的圖磚上，就能比較它目前的 SSE 與這個門檻。</p>
      </section>

      <section data-chapter="resident">
        <h3>離開視野的圖磚去了哪裡？</h3>
        <p>目標圖磚會加入常駐集合，集合裡的圖磚都佔用 GPU 資源。圖磚不再被需要時不會立刻刪除，因為相機稍微一動，它可能馬上又要出現。</p>
        <p>它會先淡出，並在快取中保留 18 個影格。這段期間都沒有再被需要，就會轉為紅色；超過第 26 個影格後，幾何與材質資源便會釋放。</p>
        <figure>
          <div data-figure="decay"></div>
          <figcaption>一個被留下的圖磚的不透明度。標記淘汰時會稍微變亮，方便你在場景中看出哪些圖磚即將消失。</figcaption>
        </figure>
      </section>

      <section data-chapter="buildings">
        <h3>建築為什麼不會跳來跳去？</h3>
        <p>每個世界座標網格都有一個優先值 $q = H(i,j,s)$，由座標和固定種子雜湊而來，永遠不變。細節層級只會移動門檻，決定哪些網格要畫出建築。</p>
        <div class="lesson-eq">
          <div>$$B_l(i,j) = \\bigl[\\,q < \\rho_l\\,u(x,z)\\,\\bigr]$$</div>
          <dl>
            <dt>$\\rho_l$</dt><dd>第 $l$ 層的密度：5%、18%、50%、100%</dd>
            <dt>$u$</dt><dd>形成疏密街區的城市密度場</dd>
          </dl>
        </div>
        <p>因為 $\\rho_0 < \\rho_1 < \\rho_2 < \\rho_3$，每一層都包含前一層的所有建築。最後再用坡度測試，去除地面過陡的位置。</p>
        <figure>
          <div data-figure="buildings"></div>
          <figcaption>同一塊邊長 128 單位街區的俯視圖。顏色代表每棟建築最早出現的層級。</figcaption>
        </figure>
      </section>

      <section data-chapter="code">
        <h3>完整流程</h3>
        <p>把這些規則組合起來，只需要一個遞迴函式和一個清理迴圈。</p>
        ${snippet}
      </section>
    `,
  },
};
