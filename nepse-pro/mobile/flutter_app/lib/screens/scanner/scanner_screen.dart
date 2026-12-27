import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../providers/market_provider.dart';
import '../../widgets/surface_card.dart';

class ScannerScreen extends StatelessWidget {
  const ScannerScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final stocks = context.watch<MarketProvider>().sampleStocks;
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        const Text('Stock Scanner (RSI & Valuation)', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
        const SizedBox(height: 12),
        for (final s in stocks) ...[
          SurfaceCard(
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(s.symbol, style: const TextStyle(fontWeight: FontWeight.w600)),
                Text('P/E ${s.pe.toStringAsFixed(1)} · RSI ${s.rsi.toStringAsFixed(1)}', style: const TextStyle(color: Color(0xFFCBD5E1), fontSize: 12)),
              ],
            ),
          ),
          const SizedBox(height: 8),
        ],
      ],
    );
  }
}
