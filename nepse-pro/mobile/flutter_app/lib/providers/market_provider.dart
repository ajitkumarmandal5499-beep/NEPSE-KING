import 'package:flutter/foundation.dart';
import '../models/market_models.dart';
import '../services/api_service.dart';

class MarketProvider extends ChangeNotifier {
  MarketProvider(this._api);

  final ApiService _api;
  List<MarketIndexModel> indices = const [];
  bool loading = false;

  final List<StockQuote> sampleStocks = const [
    StockQuote(symbol: 'NABIL', name: 'Nabil Bank Ltd.', sector: 'Commercial Banks', ltp: 542.0, changePct: 1.4, volume: 48210, pe: 20.5, rsi: 58.2),
    StockQuote(symbol: 'CHCL', name: 'Chilime Hydropower', sector: 'Hydropower', ltp: 518.0, changePct: -0.8, volume: 36100, pe: 43.9, rsi: 44.1),
    StockQuote(symbol: 'NLIC', name: 'Nepal Life Insurance', sector: 'Life Insurance', ltp: 765.0, changePct: 0.6, volume: 19840, pe: 34.2, rsi: 52.8),
    StockQuote(symbol: 'NTC', name: 'Nepal Telecom', sector: 'Others', ltp: 896.0, changePct: 0.3, volume: 14500, pe: 20.3, rsi: 49.5),
  ];

  Future<void> refresh() async {
    loading = true;
    notifyListeners();
    indices = await _api.fetchIndices();
    loading = false;
    notifyListeners();
  }
}
