class MarketIndexModel {
  final String code;
  final String name;
  final double value;
  final double changePct;
  final String dataTag;

  const MarketIndexModel({
    required this.code,
    required this.name,
    required this.value,
    required this.changePct,
    required this.dataTag,
  });

  factory MarketIndexModel.fromJson(Map<String, dynamic> json) {
    return MarketIndexModel(
      code: json['code'] as String? ?? 'NEPSE',
      name: json['name'] as String? ?? 'NEPSE Index',
      value: (json['value'] as num?)?.toDouble() ?? 0,
      changePct: (json['change_pct'] as num?)?.toDouble() ?? 0,
      dataTag: json['data_tag'] as String? ?? 'SIMULATED',
    );
  }
}

class StockQuote {
  final String symbol;
  final String name;
  final String sector;
  final double ltp;
  final double changePct;
  final int volume;
  final double pe;
  final double rsi;

  const StockQuote({
    required this.symbol,
    required this.name,
    required this.sector,
    required this.ltp,
    required this.changePct,
    required this.volume,
    required this.pe,
    required this.rsi,
  });
}
