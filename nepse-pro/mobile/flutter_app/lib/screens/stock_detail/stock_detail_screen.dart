import 'package:flutter/material.dart';
import '../../models/market_models.dart';
import '../../widgets/surface_card.dart';

class StockDetailScreen extends StatelessWidget {
  const StockDetailScreen({super.key, required this.stock});

  final StockQuote stock;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(stock.symbol), backgroundColor: const Color(0xFF0E1628)),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          SurfaceCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(stock.name, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w600)),
                const SizedBox(height: 4),
                Text('${stock.sector} · SIMULATED FIXTURE', style: const TextStyle(color: Color(0xFF94A3B8), fontSize: 12)),
                const SizedBox(height: 16),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text('NPR ${stock.ltp.toStringAsFixed(2)}', style: const TextStyle(fontSize: 24, fontWeight: FontWeight.bold)),
                    ChangeText(stock.changePct),
                  ],
                ),
                const Divider(height: 24, color: Color(0xFF1E2D47)),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text('P/E: ${stock.pe.toStringAsFixed(1)}x'),
                    Text('RSI (14): ${stock.rsi.toStringAsFixed(1)}'),
                    Text('Vol: ${stock.volume}'),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
