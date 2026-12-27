import 'dart:convert';
import 'package:http/http.dart' as http;
import '../models/market_models.dart';

class ApiService {
  ApiService({String? baseUrl})
      : baseUrl = baseUrl ?? const String.fromEnvironment('API_BASE_URL', defaultValue: 'http://localhost:8000');

  final String baseUrl;

  Future<List<MarketIndexModel>> fetchIndices() async {
    try {
      final resp = await http.get(Uri.parse('$baseUrl/v1/market/snapshot')).timeout(const Duration(seconds: 6));
      if (resp.statusCode == 200) {
        final data = jsonDecode(resp.body) as Map<String, dynamic>;
        final raw = data['indices'] as List<dynamic>? ?? [];
        return raw.map((e) => MarketIndexModel.fromJson(e as Map<String, dynamic>)).toList();
      }
    } catch (_) {
      // Fallback to clearly labeled simulated fixtures when backend is unreachable
    }
    return const [
      MarketIndexModel(code: 'NEPSE', name: 'NEPSE Index', value: 2684.42, changePct: 0.91, dataTag: 'SIMULATED'),
      MarketIndexModel(code: 'SENSITIVE', name: 'Sensitive Index', value: 472.16, changePct: 0.82, dataTag: 'SIMULATED'),
      MarketIndexModel(code: 'FLOAT', name: 'Float Index', value: 184.95, changePct: -0.34, dataTag: 'SIMULATED'),
    ];
  }
}
