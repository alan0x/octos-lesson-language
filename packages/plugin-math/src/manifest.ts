/** The math plugin's manifest. It imports nothing, so the core can read it (decision 0013 §3). */
export const MATH_PLUGIN_MANIFEST = {
  id: "math",
  // 0.2.0: the number line (decision 0013). 0.3.0: jump lanes for several jumps on one line (decision 0017).
  // 0.4.0: the fraction model (decision 0021). 0.4.1: grids fill column by column. 0.4.2: a share marks one
  // piece of each part; the program writes a fraction's other form beside its label (0021 amendment 2).
  // 0.5.0: trading tens and ones, the `base_ten_trade` card (decision 0023). 0.6.0: the mat speaks Chinese
  // (0023 amendment 3). 0.7.0: a slider on a place's count, each stop one trade (0023 amendment 4).
  // 0.8.0: the place-value chart, the `place_value_chart` card (decision 0025). 0.9.0: adding and subtracting
  // on the chart as the written method, the `place_value_trade` card (decision 0026). 0.10.0: making ten to add
  // on two ten frames, the `make_ten` card (decision 0027). 0.11.0: an amount counted in another unit, the
  // `place_value_times_ten` card (decision 0028). 0.11.1: a lesson's demonstration on a tap card plays one action
  // at a time, a step's slot each (owner, 2026-11-27; 0026 revision 2); lessons still require 0.11.0. 0.12.0:
  // comparing two numbers by place, the `place_value_compare` card (decision 0029). 0.12.1: a times-ten card that
  // says `times` reads a pair whose digit is 1 (100 and 10) as a times pair, and its builder takes the shape
  // (0028 revision 4); a lesson that asks such a pair requires 0.12.1 (`place-value-times-ten-digit-one-times`),
  // other times-ten lessons still 0.11.0. 0.12.2: on the times-ten card ten parts put together are seen flying
  // into the one they become (owner review, 2026-11-29; 0028 revision 5); lessons' requirements are unchanged.
  // 0.13.0: the figure, the `figure` builder on the core geometry kind (decision 0030); its lessons require the
  // player's geometry features (0.21.0), not this plugin. 0.14.0: the figure's crossings, arcs through points and
  // coordinates that follow a point (0030 amendment 1); its lessons require the player's 0.22.0 features. 0.15.0: a
  // crossing and an arc through points that follow the parts a lesson number moves, computed by the player (0030
  // amendment 2); such lessons require the player's 0.23.0 `geometry:constructions`. 0.16.0: a point given from another
  // that lies on a line or a circle and keeps its distance or its angle (0030 amendment 3); one that moves requires the
  // player's 0.24.0 `geometry:line-circle-crossing` where a line meets a circle. 0.17.0: the solution-set component
  // `math/number_line_solution@1`, run by the player (decision 0032); its lessons require player 0.26.0. 0.19.0 (0.18.0
  // is the Fourier drawing's): counters and groups, the components `math/ten_frame@1`, `math/part_whole@1`,
  // `math/equal_groups@1` and `math/share@1` (decision 0035); their lessons require player 0.26.0. 0.20.0: tape
  // diagrams, bar models and ratio tables, the components `math/compare_bars@1`, `math/unit_bars@1` and
  // `math/ratio_table@1`, and `part_whole`'s `layout` (decision 0036); their lessons require player 0.26.0. 0.21.0:
  // fraction models, the components `math/fraction_parts@1`, `math/fraction_strips@1` and `math/hundred_grid@1`
  // (decision 0037); their lessons require player 0.26.0. 0.22.0: the number line family, the components
  // `math/number_line_steps@1`, `math/number_line_skips@1`, `math/number_line_points@1` and `math/number_line_names@1`
  // (decision 0039); their lessons require player 0.26.0. 0.23.0: clocks, time lines and coins, the components
  // `math/clock@1`, `math/time_line@1` and `math/coins@1` (decision 0040); their lessons require player 0.26.0.
  // 0.24.0: measuring tools, the components `math/ruler@1`, `math/scale_reading@1` and `math/protractor@1` (decision
  // 0041); their lessons require player 0.26.0. 0.25.0: algebra and area, the components `math/area_model@1`,
  // `math/fraction_product@1`, `math/algebra_tiles@1` and `math/balance@1` (decision 0042); their lessons require player 0.26.0.
  // 0.26.0: probability and sets, the components `math/chance@1`, `math/sample_space@1`, `math/venn@1` and
  // `math/two_way@1` (decision 0043); their lessons require player 0.26.0. 0.27.0: a product's stated factors on
  // `math/area_model@1`, `first_whole` and `second_whole` (decision 0045 §2); a lesson that writes them requires it.
  // 0.28.0: the hundred grid and the fraction strips as teaching instruments (decision 0049), with `hundred_grid`'s
  // `area` and `reveal` and `fraction_strips`' `aligned`; a lesson that writes one requires it, any other does not.
  version: "0.28.0",
  // Every subject plugin depends on the shared tools (decision 0012).
  depends: { shared: "0.4.0" },
  ollCore: ">=0.10.0",
} as const;
